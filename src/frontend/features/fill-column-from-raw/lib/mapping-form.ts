/**
 * What the fill dialog starts from when the column already has a mapping
 * (pure). Docs (Hebrew): docs/enrichment-editing.md
 */
import type { ColumnMapping } from "@/shared/api/generated";

export type WriteMode = ColumnMapping["write_mode"];

/** A target table that fills the column from a raw column. */
export type FillTable = { id: string; name: string };

/** The value of the "all tables" choice; any other value is a table id. */
export const ALL_TABLES = "";

/** The form's choices: raw column, write mode, and which tables to fill. */
export type FillChoice = {
  rawColumn: string;
  writeMode: WriteMode;
  scope: string;
};

export const EMPTY_CHOICE: FillChoice = {
  rawColumn: "",
  writeMode: "only_empty",
  scope: ALL_TABLES,
};

/** The column's mappings in the tables that fill it from the raw data. */
export function ownMappings(input: {
  mappings: readonly ColumnMapping[];
  fieldKey: string;
  tables: readonly FillTable[];
}): ColumnMapping[] {
  const ids = new Set(input.tables.map((table) => table.id));
  return input.mappings.filter(
    (mapping) =>
      mapping.field_key === input.fieldKey && ids.has(mapping.target_table_id),
  );
}

/** One mapping that stands for the whole scope, or null when they differ. */
function sharedMapping(
  own: readonly ColumnMapping[],
  tables: readonly FillTable[],
): ColumnMapping | null {
  const [first] = own;
  if (!first || own.length !== tables.length) return null;
  const isShared = own.every(
    (mapping) =>
      mapping.raw_column === first.raw_column &&
      mapping.write_mode === first.write_mode,
  );
  return isShared ? first : null;
}

/**
 * The mapping the scope stands for: that table's, or for all the tables the
 * one they share. A single table fills its own whatever the scope says.
 */
export function mappingForScope(input: {
  own: readonly ColumnMapping[];
  tables: readonly FillTable[];
  scope: string;
}): ColumnMapping | null {
  const { own, tables, scope } = input;
  if (tables.length < 2) return own[0] ?? null;
  if (scope === ALL_TABLES) return sharedMapping(own, tables);
  return own.find((mapping) => mapping.target_table_id === scope) ?? null;
}

/**
 * Where the dialog starts: the recorded mapping when there is one. All the
 * tables when they share it, else the first table that has one. A raw column
 * no longer among the choices is not picked.
 */
export function initialChoice(input: {
  own: readonly ColumnMapping[];
  tables: readonly FillTable[];
  rawColumns: readonly string[];
}): FillChoice {
  const { own, tables, rawColumns } = input;
  const [first] = own;
  if (!first) return EMPTY_CHOICE;
  const shared = sharedMapping(own, tables);
  const isOneTable = tables.length < 2;
  const scope = shared || isOneTable ? ALL_TABLES : first.target_table_id;
  const mapping = shared ?? first;
  return {
    rawColumn: rawColumns.includes(mapping.raw_column)
      ? mapping.raw_column
      : "",
    writeMode: mapping.write_mode,
    scope,
  };
}
