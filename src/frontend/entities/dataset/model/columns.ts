/** System row id shared by the raw and enrichment tables. */
export const MARIO_ID_COLUMN = "mario_id";

/**
 * Whether the viewer's selection covers the row — computed by the server and
 * sent with every row, since the browser holds one page of a selection that
 * may span millions of rows.
 */
export const MARIO_SELECTED_COLUMN = "mario_selected";

/**
 * A grid column of a Dataset table; `kind` picks its filter. `filter_id`
 * differs from `id` when both tables have a column of that name.
 */
export type DatasetGridColumn = {
  id: string;
  filter_id: string;
  kind: "text" | "number";
  /** How an enrichment cell is edited by hand; null for a read-only column. */
  edit: DatasetGridColumnEdit | null;
  /**
   * Names to show in place of stored ids, by id (the target table column
   * shows each table's Hebrew name). Null when the column shows its values.
   */
  value_labels?: Readonly<Record<string, string>> | null;
};

/** An editable enrichment column, from its standard field. */
export type DatasetGridColumnEdit = {
  /**
   * "options": picked from the field's value list (and its hierarchy);
   * "raw_column": copied from a raw column the user picks (column menu).
   */
  fill_mode: "manual" | "options" | "raw_column";
  data_type: string;
  /** Column (`id`) of the parent field in the hierarchy, if any. */
  parent_id: string | null;
  /** Hebrew label per list code. */
  labels: Record<string, string>;
  /** The target tables that fill the column from a raw column, by name. */
  raw_tables?: readonly { id: string; name: string }[];
  /** The target tables that have this field; a row of another has no use for it. */
  table_ids?: readonly string[];
};

/** Columns of both sides of a Dataset's working view. */
export type DatasetGridColumns = {
  raw: DatasetGridColumn[];
  enrichment: DatasetGridColumn[];
};

/** System column: how far the row is on its way to approval. */
export const ENTITY_STATUS_COLUMN = "entity_status";

/** System column: what the team lead asked to fix in a returned row. */
export const APPROVAL_NOTE_COLUMN = "approval_note";

/** What the user may do with a Dataset's rows. */
export type RowPermissions = {
  /** Edit rows that were not sent, send them, and take them back. */
  canEdit: boolean;
  /** Team lead: edit sent rows, approve or return them, undo an approval. */
  canApprove: boolean;
};

/**
 * Whether the user may edit the row's values: until it is sent it is the
 * editor's, then the team lead's, and once approved nobody's.
 */
export function canEditRow(
  row: Readonly<Record<string, unknown>> | undefined,
  permissions: RowPermissions,
): boolean {
  const status = row?.[ENTITY_STATUS_COLUMN];
  if (status === "approved") return false;
  return status === "sent" ? permissions.canApprove : permissions.canEdit;
}

/**
 * Whether the row's target table lacks the column's field: such a cell has
 * no use for the row, so it is greyed and not edited. A row not yet assigned
 * may still go to any table, so this is false for it.
 */
export function isOutsideRowTable(
  row: Readonly<Record<string, unknown>> | undefined,
  column: DatasetGridColumn | undefined,
): boolean {
  const tableIds = column?.edit?.table_ids;
  const table = row?.target_table_id;
  return (
    tableIds !== undefined &&
    typeof table === "string" &&
    table !== "" &&
    !tableIds.includes(table)
  );
}
