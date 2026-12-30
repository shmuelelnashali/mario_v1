/**
 * Column fill from a raw column: the per-row decision (pure, no IO).
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import "server-only";

import type { RawColumnRef, WorkColumnValue, WorkRow } from "@/core/physical";
import { convertValue, type TableFieldRef } from "@/modules/standards/public";

import type { ColumnFillBody } from "../../schemas";

/** What a fill writes, checked before its run starts. */
export type ColumnFillPlan = {
  /** The enrichment column (physical name). */
  fieldKey: string;
  /** The raw column copied from. */
  source: RawColumnRef;
  writeMode: ColumnFillBody["write_mode"];
  /** The column's mapped field in each target table the fill covers. */
  fieldsByTable: Map<string, TableFieldRef>;
  /** Rows not yet assigned take the raw value too (as text). */
  shouldFillUnassigned: boolean;
};

function isBlank(value: string | null | undefined): boolean {
  return value == null || value.trim() === "";
}

/** The raw value as the cell stores it: typed for an assigned row. */
function cellValue(input: {
  raw: string;
  field: TableFieldRef | undefined;
  noteKey: string;
  notes: Record<string, unknown>;
}): string | null {
  const { raw, field, noteKey, notes } = input;
  if (!field) return raw;
  const converted = convertValue({
    value: raw,
    from: "text",
    to: field.data_type,
    toParams: field.type_params,
  });
  if (!converted.ok) {
    notes[noteKey] = converted.reason;
    return null;
  }
  delete notes[noteKey];
  return converted.value === "" ? null : converted.value;
}

/**
 * The row's mapped field (none while unassigned) and current value, or null
 * when the fill leaves the row: sent, assigned to a table the fill does not
 * cover, not assigned while the fill covers assigned rows only, or (filling
 * empty cells only) already holding a value.
 */
function rowTarget(
  plan: ColumnFillPlan,
  work: WorkRow,
): { field: TableFieldRef | undefined; current: string | null } | null {
  if (work.sent_at) return null;
  const field = work.target_table_id
    ? plan.fieldsByTable.get(work.target_table_id)
    : undefined;
  if (work.target_table_id && !field) return null;
  if (!work.target_table_id && !plan.shouldFillUnassigned) return null;
  const current = work.fields[plan.fieldKey] ?? null;
  if (plan.writeMode === "only_empty" && !isBlank(current)) return null;
  return { field, current };
}

/**
 * One row's write, or null to leave it: `only_empty` fills only a blank cell
 * (spaces count as blank) from a non-blank raw value; `overwrite` gives every
 * cell the raw value, a blank one clearing it. A row assigned to a table
 * without the mapped field, a sent row, or a value already there is left.
 */
export function planFillRow(input: {
  plan: ColumnFillPlan;
  work: WorkRow;
  rawValue: string | null;
}): WorkColumnValue | null {
  const { plan, work } = input;
  const target = rowTarget(plan, work);
  if (!target) return null;
  const { field, current } = target;
  const raw = input.rawValue ?? "";
  if (plan.writeMode === "only_empty" && isBlank(raw)) return null;

  const notes = { ...work.row_notes };
  const value = isBlank(raw)
    ? null
    : cellValue({ raw, field, noteKey: `convert:${plan.fieldKey}`, notes });
  const hasNotesChanged =
    JSON.stringify(notes) !== JSON.stringify(work.row_notes);
  if (value === current && !hasNotesChanged) return null;
  return {
    rowId: work.row_id,
    value,
    expectedRowVersion: work.row_version,
    rowNotes: hasNotesChanged ? notes : null,
  };
}
