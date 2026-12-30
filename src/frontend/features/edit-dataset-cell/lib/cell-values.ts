/**
 * Cell value helpers: text form, patch value, ancestors, row version, whether a column is editable.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import type { DatasetGridColumn, DatasetRow } from "@/entities/dataset";

/** A cell's value as the text the server stores; blank for none. */
export function cellText(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  // Rows carry text, numbers and booleans; anything else has no cell text.
  return typeof value === "number" || typeof value === "boolean"
    ? String(value)
    : "";
}

/** What the editor hands back, as the PATCH body's value: blank clears. */
export function toPatchValue(value: unknown): string | null {
  const text = cellText(value).trim();
  return text === "" ? null : text;
}

/**
 * The row's values for every ancestor of `column` in the hierarchy, by
 * column id. The server narrows a list by them; blank ones are skipped.
 */
export function ancestorValues(
  columns: readonly DatasetGridColumn[],
  column: DatasetGridColumn,
  row: DatasetRow | undefined,
): Record<string, string> {
  const byId = new Map(columns.map((each) => [each.id, each]));
  const values: Record<string, string> = {};
  const seen = new Set<string>([column.id]);
  let parentId = column.edit?.parent_id ?? null;
  while (parentId !== null && !seen.has(parentId)) {
    seen.add(parentId);
    const value = cellText(row?.[parentId]);
    if (value !== "") {
      values[parentId] = value;
    }
    parentId = byId.get(parentId)?.edit?.parent_id ?? null;
  }
  return values;
}

/** The row's version, sent as If-Match; null when the row carries none. */
export function rowVersionOf(row: DatasetRow | undefined): number | null {
  const version = row?.row_version;
  return typeof version === "number" ? version : null;
}

/** The row's target table, which narrows its list values; null if unassigned. */
export function targetTableOf(row: DatasetRow | undefined): string | null {
  const table = row?.target_table_id;
  return typeof table === "string" && table !== "" ? table : null;
}

/** Hand-written text cannot be checked for these, so they stay read-only. */
const READ_ONLY_TYPES = new Set(["guid", "wkt"]);

export function isEditableColumn(column: DatasetGridColumn): boolean {
  return (
    column.edit !== null &&
    (column.edit.fill_mode === "options" ||
      !READ_ONLY_TYPES.has(column.edit.data_type))
  );
}
