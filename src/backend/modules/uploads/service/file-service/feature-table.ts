import "server-only";

import type { FileServiceFeatureRow } from "./types";

const GEOMETRY_COLUMN = "geometry";

/** Metadata columns of every feature table, in this order. */
export const METADATA_COLUMNS = [
  "feature_id",
  "layer_name",
  "geometry_type",
  "file_id",
  "item_id",
  "file_name",
  "file_path",
  "file_md5",
  "extension",
  "record_collection_time",
  "create_date",
  "last_modified_date",
] as const;

const RESERVED_COLUMNS = new Set<string>([
  GEOMETRY_COLUMN,
  ...METADATA_COLUMNS,
]);

/** A table row: column name to text, with null for a missing value. */
export type FeatureTableRow = Record<string, string | null>;

function valueText(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "string") {
    return value;
  }
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }
  return JSON.stringify(value);
}

function parseJson(raw: unknown): unknown {
  if (typeof raw !== "string") {
    return raw;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/** `feature_attributes` is a JSON list of `{ key, value }`. */
function attributeEntries(raw: unknown): Array<[string, string | null]> {
  const parsed = parseJson(raw);
  if (!Array.isArray(parsed)) {
    return [];
  }
  const entries: Array<[string, string | null]> = [];
  for (const item of parsed as unknown[]) {
    if (item && typeof item === "object" && "key" in item) {
      const { key, value } = item as { key: unknown; value?: unknown };
      if (typeof key === "string" && key.length > 0) {
        entries.push([key, valueText(value)]);
      }
    }
  }
  return entries;
}

/**
 * One service row as a table row: the WKT geometry, the metadata columns and
 * the attributes. An attribute named like a metadata column is prefixed with
 * `attr.` so the metadata value is kept.
 */
export function toTableRow(row: FileServiceFeatureRow): FeatureTableRow {
  const table: FeatureTableRow = {
    [GEOMETRY_COLUMN]: valueText(row[GEOMETRY_COLUMN]),
  };
  for (const column of METADATA_COLUMNS) {
    table[column] = valueText(row[column]);
  }
  for (const [key, value] of attributeEntries(row.feature_attributes)) {
    table[RESERVED_COLUMNS.has(key) ? `attr.${key}` : key] = value;
  }
  return table;
}

/** Geometry, then the metadata columns, then the attributes seen in any row. */
export function tableColumns(seen: ReadonlySet<string>): string[] {
  const attributes = [...seen].filter(
    (column) => !RESERVED_COLUMNS.has(column),
  );
  return [GEOMETRY_COLUMN, ...METADATA_COLUMNS, ...attributes];
}

/** Text is always quoted so an empty string stays distinct from a missing value. */
function csvCell(value: string | null | undefined): string {
  return value === null || value === undefined
    ? ""
    : `"${value.replaceAll('"', '""')}"`;
}

export function csvRecord(
  columns: readonly string[],
  row: FeatureTableRow,
): string {
  return `${columns.map((column) => csvCell(row[column])).join(",")}\n`;
}
