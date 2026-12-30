import "server-only";

import {
  updateWorkRows,
  type WorkRow,
  type WorkRowUpdate,
} from "@/core/physical";

import {
  convertValue,
  sanitizeAssignedPath,
  type DataType,
  type TableTree,
} from "@/modules/standards/public";

import type { FieldTypeMeta } from "./rows-trees";

function pruneAssignWarnings(notes: Record<string, unknown>): void {
  for (const key of Object.keys(notes)) {
    if (key.startsWith("convert:") || key.startsWith("path:")) {
      delete notes[key];
    }
  }
}

function fieldKeysForTable(tree: TableTree): Set<string> {
  return new Set(tree.fields.map((f) => f.fieldKey));
}

function metaLookup(
  fieldMetas: readonly FieldTypeMeta[],
  tableId: string,
  fieldKey: string,
): FieldTypeMeta | undefined {
  return fieldMetas.find(
    (m) => m.tableId === tableId && m.fieldKey === fieldKey,
  );
}

function identityPhysicalKey(
  identityByTable: Map<string, string>,
  tableId: string | null,
): string | null {
  if (!tableId) return null;
  const raw = identityByTable.get(tableId);
  return raw ? raw.toLowerCase() : null;
}

function presentValue(value: string | null | undefined): value is string {
  return value != null && value.trim() !== "";
}

function applyIdentityPatch(input: {
  patch: Record<string, string | null>;
  identityByTable: Map<string, string>;
  oldTableId: string | null;
  newTableId: string | null;
}): void {
  const oldKey = identityPhysicalKey(input.identityByTable, input.oldTableId);
  if (oldKey) input.patch[oldKey] = null;
  if (!input.newTableId) return;
  const newKey = identityPhysicalKey(input.identityByTable, input.newTableId);
  if (newKey) input.patch[newKey] = crypto.randomUUID();
}

function convertFieldValue(input: {
  raw: string;
  from: DataType;
  to: DataType;
  toParams: Record<string, unknown>;
  fieldKey: string;
  patch: Record<string, string | null>;
  notes: Record<string, unknown>;
}): string {
  const converted = convertValue({
    value: input.raw,
    from: input.from,
    to: input.to,
    toParams: input.toParams,
  });
  if (!converted.ok) {
    input.patch[input.fieldKey] = null;
    input.notes[`convert:${input.fieldKey}`] = converted.reason;
    return "";
  }
  input.patch[input.fieldKey] = converted.value;
  return converted.value;
}

function convertAndRetainFields(input: {
  row: WorkRow;
  oldTableId: string | null;
  newTableId: string;
  newTree: TableTree;
  fieldKeys: readonly string[];
  fieldMetas: readonly FieldTypeMeta[];
  patch: Record<string, string | null>;
  notes: Record<string, unknown>;
  working: Record<string, string>;
}): void {
  const inNewTable = fieldKeysForTable(input.newTree);
  for (const fieldKey of input.fieldKeys) {
    const raw = input.row.fields[fieldKey];
    if (!presentValue(raw)) continue;
    const newMeta = metaLookup(input.fieldMetas, input.newTableId, fieldKey);
    if (!inNewTable.has(fieldKey) || !newMeta) {
      input.patch[fieldKey] = null;
      input.working[fieldKey] = "";
      continue;
    }
    if (newMeta.isId) {
      input.working[fieldKey] = input.patch[fieldKey] ?? raw;
      continue;
    }
    const oldMeta = input.oldTableId
      ? metaLookup(input.fieldMetas, input.oldTableId, fieldKey)
      : undefined;
    const from: DataType = oldMeta?.dataType ?? "text";
    input.working[fieldKey] = convertFieldValue({
      raw,
      from,
      to: newMeta.dataType,
      toParams: newMeta.typeParams,
      fieldKey,
      patch: input.patch,
      notes: input.notes,
    });
  }
}

function applyPathSanitize(input: {
  tree: TableTree;
  working: Record<string, string>;
  patch: Record<string, string | null>;
  notes: Record<string, unknown>;
}): void {
  const beforeSanitize = { ...input.working };
  const sanitized = sanitizeAssignedPath({
    tree: input.tree,
    values: input.working,
  });
  for (const fieldKey of Object.keys(input.working)) {
    input.working[fieldKey] = sanitized.values[fieldKey] ?? "";
  }
  for (const fieldKey of sanitized.warnedFields) {
    input.notes[`path:${fieldKey}`] = "invalid hierarchy path for target table";
  }
  for (const fieldKey of Object.keys(sanitized.values)) {
    const next = sanitized.values[fieldKey] ?? "";
    const before = beforeSanitize[fieldKey] ?? "";
    if (next === before) continue;
    input.patch[fieldKey] = next === "" ? null : next;
  }
}

function mergePatchIntoRow(input: {
  row: WorkRow;
  patch: Record<string, string | null>;
  targetTableId: string | null;
  notes: Record<string, unknown>;
}): WorkRow {
  const fields = { ...input.row.fields };
  for (const [key, value] of Object.entries(input.patch)) {
    fields[key] = value;
  }
  return {
    ...input.row,
    target_table_id: input.targetTableId,
    row_notes: input.notes,
    fields,
  };
}

type TargetChangeInput = {
  row: WorkRow;
  targetTableId: string | null;
  trees: TableTree[];
  identityByTable: Map<string, string>;
  fieldMetas: FieldTypeMeta[];
  fieldKeys: readonly string[];
};

export type TargetChange = { update: WorkRowUpdate; next: WorkRow };

function toTargetChange(input: {
  row: WorkRow;
  patch: Record<string, string | null>;
  targetTableId: string | null;
  notes: Record<string, unknown>;
}): TargetChange {
  const { row, patch, targetTableId, notes } = input;
  return {
    update: {
      rowId: row.row_id,
      patch,
      ...(targetTableId === null ? { clearTarget: true } : { targetTableId }),
      rowNotes: notes,
      expectedRowVersion: row.row_version,
    },
    next: mergePatchIntoRow({ row, patch, targetTableId, notes }),
  };
}

/** What moving a row to another target table (or to none) writes. Pure. */
export function planTargetChange(input: TargetChangeInput): TargetChange {
  const { row, targetTableId } = input;
  const oldTableId = row.target_table_id;
  const patch: Record<string, string | null> = {};
  const notes = { ...row.row_notes };
  applyIdentityPatch({
    patch,
    identityByTable: input.identityByTable,
    oldTableId,
    newTableId: targetTableId,
  });

  const newTree = input.trees.find((t) => t.tableId === targetTableId);
  if (!targetTableId || !newTree) {
    return toTargetChange({ row, patch, targetTableId, notes });
  }

  pruneAssignWarnings(notes);
  const working: Record<string, string> = {};
  for (const fieldKey of input.fieldKeys) {
    working[fieldKey] = row.fields[fieldKey] ?? "";
  }

  convertAndRetainFields({
    row,
    oldTableId,
    newTableId: targetTableId,
    newTree,
    fieldKeys: input.fieldKeys,
    fieldMetas: input.fieldMetas,
    patch,
    notes,
    working,
  });
  applyPathSanitize({ tree: newTree, working, patch, notes });
  return toTargetChange({ row, patch, targetTableId, notes });
}

/** Plan and write one row; null when it changed since it was read. */
export async function applyTargetChange(
  input: TargetChangeInput & { workTable: string },
): Promise<WorkRow | null> {
  const change = planTargetChange(input);
  const applied = await updateWorkRows({
    workTable: input.workTable,
    updates: [change.update],
  });
  return applied.has(input.row.row_id) ? change.next : null;
}
