/**
 * How each enrichment column is edited in the grid: fill mode, type, parent column, Hebrew labels.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import "server-only";

import type { StandardSnapshot } from "@/modules/standards/public";

import type { GridColumnEditDto } from "../schemas";

type SnapshotField = StandardSnapshot["fields"][number];
type SnapshotTable = StandardSnapshot["tables"][number];

const fieldRef = (tableKey: string, fieldKey: string) =>
  `${tableKey}\u0000${fieldKey}`;

/** A shared column's mode: a value list wins, then a raw-column mapping. */
function mergedFillMode(
  known: GridColumnEditDto["fill_mode"] | undefined,
  own: SnapshotField["fill_mode"],
): GridColumnEditDto["fill_mode"] {
  const modes = [known, own];
  if (modes.includes("options")) return "options";
  return modes.includes("raw_column") ? "raw_column" : "manual";
}

/** The column's raw-filled tables, with this field's table if it fills so. */
function rawTablesWith(
  known: GridColumnEditDto["raw_tables"] | undefined,
  field: SnapshotField,
  table: SnapshotTable | undefined,
): GridColumnEditDto["raw_tables"] {
  const tables = known ?? [];
  return table && field.fill_mode === "raw_column"
    ? [...tables, { id: table.table_id, name: table.name }]
    : tables;
}

/** The tables that have the column, with this field's table. */
function tableIdsWith(
  known: GridColumnEditDto["table_ids"] | undefined,
  table: SnapshotTable | undefined,
): GridColumnEditDto["table_ids"] {
  const tables = known ?? [];
  return table ? [...tables, table.table_id] : tables;
}

/** One table's field folded into what is already known of its column. */
function mergeField(input: {
  known: GridColumnEditDto | undefined;
  field: SnapshotField;
  parentId: string | null;
  table: SnapshotTable | undefined;
}): GridColumnEditDto {
  const { known, field, parentId, table } = input;
  return {
    fill_mode: mergedFillMode(known?.fill_mode, field.fill_mode),
    data_type: known?.data_type ?? field.data_type,
    parent_id: known?.parent_id ?? parentId,
    labels: known?.labels ?? {},
    raw_tables: rawTablesWith(known?.raw_tables, field, table),
    table_ids: tableIdsWith(known?.table_ids, table),
  };
}

/**
 * How each standard field of a catalog is edited in the enrichment grid, by
 * work column (`physical_name`). Identity fields are not edited by hand, so
 * they have none. A field that several target tables share is merged: a value
 * list in any table makes it a list, and the labels of all tables combine
 * (the first table's label wins for a code they share), as do the tables
 * that fill it from a raw column and the tables that have it at all.
 */
export function gridColumnEdits(
  snapshot: StandardSnapshot,
): Map<string, GridColumnEditDto> {
  const columnOf = new Map(
    snapshot.fields.map((field) => [
      fieldRef(field.table_key, field.field_key),
      field.physical_name,
    ]),
  );
  const tableOf = new Map(
    snapshot.tables.map((table) => [table.table_key, table]),
  );
  const edits = new Map<string, GridColumnEditDto>();
  for (const field of snapshot.fields) {
    if (field.is_id) continue;
    const parentId = field.parent_field_key
      ? (columnOf.get(fieldRef(field.table_key, field.parent_field_key)) ??
        null)
      : null;
    edits.set(
      field.physical_name,
      mergeField({
        known: edits.get(field.physical_name),
        field,
        parentId,
        table: tableOf.get(field.table_key),
      }),
    );
  }
  for (const value of snapshot.values) {
    if (value.status !== "active") continue;
    const column = columnOf.get(fieldRef(value.table_key, value.field_key));
    const edit = column ? edits.get(column) : undefined;
    if (edit && !(value.code in edit.labels)) {
      edit.labels[value.code] = value.label_he;
    }
  }
  return edits;
}
