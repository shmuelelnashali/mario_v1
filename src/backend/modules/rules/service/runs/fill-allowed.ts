import "server-only";

import type { WorkRow } from "@/core/physical";
import {
  applyChange,
  applyChangeUnion,
  optionsFor,
  optionsForUnion,
  type HierarchyChange,
  type HierarchyEdge,
  type StandardSnapshot,
  type TableTree,
} from "@/modules/standards/public";

/** A list value's Hebrew label, by table and work column. */
export type ValueLabel = {
  tableId: string;
  /** Work column (the field's physical name), as the trees name it. */
  fieldKey: string;
  code: string;
  label: string;
};

/** Codes by label, per field, per table. */
type CodesByLabel = Map<string, Map<string, Map<string, string[]>>>;

/** The standard's trees, indexed once per run for the per-row checks. */
export type FillPlan = {
  trees: TableTree[];
  edgesByTable: Map<string, HierarchyEdge[]>;
  /** Fields that have allowed values, per target table. */
  optionKeysByTable: Map<string, Set<string>>;
  /** Fields that have allowed values in any table (for unassigned rows). */
  allOptionKeys: Set<string>;
  codesByLabel: CodesByLabel;
};

function labelKey(text: string): string {
  return text.trim().toLowerCase();
}

/** The active list values' labels of a snapshot, by table id and work column. */
export function valueLabelsOf(
  snapshot: Pick<StandardSnapshot, "tables" | "fields" | "values">,
): ValueLabel[] {
  const tableIdByKey = new Map(
    snapshot.tables.map((t) => [t.table_key, t.table_id]),
  );
  const columnOf = new Map(
    snapshot.fields.map((f) => [
      `${f.table_key}\u0000${f.field_key}`,
      f.physical_name,
    ]),
  );
  return snapshot.values.flatMap((value) => {
    const tableId = tableIdByKey.get(value.table_key);
    const fieldKey = columnOf.get(`${value.table_key}\u0000${value.field_key}`);
    if (!tableId || !fieldKey || value.status !== "active") return [];
    return [{ tableId, fieldKey, code: value.code, label: value.label_he }];
  });
}

function indexLabels(labels: readonly ValueLabel[]): CodesByLabel {
  const byTable: CodesByLabel = new Map();
  for (const { tableId, fieldKey, code, label } of labels) {
    const byField =
      byTable.get(tableId) ?? new Map<string, Map<string, string[]>>();
    const byLabel = byField.get(fieldKey) ?? new Map<string, string[]>();
    const codes = byLabel.get(labelKey(label)) ?? [];
    if (!codes.includes(code)) codes.push(code);
    byLabel.set(labelKey(label), codes);
    byField.set(fieldKey, byLabel);
    byTable.set(tableId, byField);
  }
  return byTable;
}

export function buildFillPlan(
  trees: TableTree[],
  labels: readonly ValueLabel[] = [],
): FillPlan {
  const optionKeysByTable = new Map(
    trees.map((tree) => [
      tree.tableId,
      new Set(tree.edges.map((edge) => edge.fieldKey)),
    ]),
  );
  return {
    trees,
    edgesByTable: new Map(trees.map((t) => [t.tableId, [...t.edges]])),
    optionKeysByTable,
    allOptionKeys: new Set(
      [...optionKeysByTable.values()].flatMap((keys) => [...keys]),
    ),
    codesByLabel: indexLabels(labels),
  };
}

/**
 * The code whose Hebrew label is this value (spaces and case aside), in the
 * row's table or, unassigned, in any table. Null when no label or more than
 * one code has it: a guess would be worse than a note.
 */
export function codeForLabel(input: {
  plan: FillPlan;
  work: Pick<WorkRow, "target_table_id">;
  fieldKey: string;
  value: string;
}): string | null {
  const { plan, work, fieldKey } = input;
  const tables = work.target_table_id
    ? [plan.codesByLabel.get(work.target_table_id)]
    : [...plan.codesByLabel.values()];
  const codes = new Set(
    tables.flatMap(
      (byField) => byField?.get(fieldKey)?.get(labelKey(input.value)) ?? [],
    ),
  );
  return codes.size === 1 ? ([...codes][0] ?? null) : null;
}

/** Whether the field has a list of allowed values for this row's table. */
export function isOptionField(
  plan: FillPlan,
  work: Pick<WorkRow, "target_table_id">,
  fieldKey: string,
): boolean {
  if (work.target_table_id) {
    return (
      plan.optionKeysByTable.get(work.target_table_id)?.has(fieldKey) ?? false
    );
  }
  return plan.allOptionKeys.has(fieldKey);
}

function isAssignedValueAllowed(input: {
  value: string;
  fieldKey: string;
  targetTableId: string;
  plan: FillPlan;
  row: Record<string, string>;
}): boolean {
  const edges = input.plan.edgesByTable.get(input.targetTableId) ?? [];
  if (edges.length === 0) return true;
  const parentField = input.plan.trees
    .find((t) => t.tableId === input.targetTableId)
    ?.fields.find((f) => f.fieldKey === input.fieldKey)?.parentFieldKey;
  const parentCode = parentField ? (input.row[parentField] ?? "") : "";
  const allowed = optionsFor(edges, input.fieldKey, parentCode);
  return allowed.length === 0 || allowed.includes(input.value);
}

function isUnassignedValueAllowed(input: {
  value: string;
  fieldKey: string;
  plan: FillPlan;
  row: Record<string, string>;
}): boolean {
  // Each table may give the field a different parent, so collect them all.
  const parents: Record<string, string> = {};
  for (const tree of input.plan.trees) {
    const parentField = tree.fields.find(
      (f) => f.fieldKey === input.fieldKey,
    )?.parentFieldKey;
    if (parentField) parents[parentField] = input.row[parentField] ?? "";
  }
  const union = optionsForUnion(input.fieldKey, parents, input.plan.trees);
  return union.length === 0 || union.some((opt) => opt.code === input.value);
}

/** An allowed value for the row's table (the union of all tables when unassigned). */
export function isValueAllowedForRow(input: {
  work: Pick<WorkRow, "target_table_id">;
  value: string;
  fieldKey: string;
  plan: FillPlan;
  row: Record<string, string>;
}): boolean {
  if (input.work.target_table_id) {
    return isAssignedValueAllowed({
      value: input.value,
      fieldKey: input.fieldKey,
      targetTableId: input.work.target_table_id,
      plan: input.plan,
      row: input.row,
    });
  }
  return isUnassignedValueAllowed(input);
}

function rowFieldKeys(work: WorkRow, trees: TableTree[]): Set<string> {
  if (work.target_table_id) {
    const tree = trees.find((t) => t.tableId === work.target_table_id);
    return new Set(tree?.fields.map((f) => f.fieldKey) ?? []);
  }
  return new Set(trees.flatMap((t) => t.fields.map((f) => f.fieldKey)));
}

/** The row after the value: ancestors filled, descendants that no longer fit cleared. */
export function resolveHierarchyChange(input: {
  work: WorkRow;
  plan: FillPlan;
  fieldKey: string;
  value: string;
  row: Record<string, string>;
}): HierarchyChange | null {
  if (input.work.target_table_id) {
    const tree = input.plan.trees.find(
      (t) => t.tableId === input.work.target_table_id,
    );
    if (!tree) return null;
    return applyChange({
      edges: tree.edges,
      fields: tree.fields,
      fieldKey: input.fieldKey,
      code: input.value,
      current: input.row,
    });
  }
  return applyChangeUnion({
    fieldKey: input.fieldKey,
    code: input.value,
    current: input.row,
    trees: input.plan.trees,
  });
}

export function writeHierarchyChange(input: {
  work: WorkRow;
  plan: FillPlan;
  change: HierarchyChange;
  patch: Record<string, string | null>;
  row: Record<string, string>;
}): void {
  const allowedKeys = rowFieldKeys(input.work, input.plan.trees);
  for (const [key, next] of Object.entries(input.change.values)) {
    if (!allowedKeys.has(key)) continue;
    input.patch[key] = next === "" ? null : next;
    input.row[key] = next;
    input.work.fields[key] = next === "" ? null : next;
  }
}
