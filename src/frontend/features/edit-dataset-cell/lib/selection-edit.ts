/**
 * When a cell edit covers every selected row instead of one.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import type { CellEditRequestEvent } from "ag-grid-community";

import { MARIO_SELECTED_COLUMN } from "@/entities/dataset";
import type { DatasetGridColumn, DatasetRow } from "@/entities/dataset";

import { cellText, toPatchValue } from "./cell-values";

type CellEdit = Pick<
  CellEditRequestEvent<DatasetRow>,
  "data" | "colDef" | "oldValue" | "newValue"
>;

/** One value about to be written into a column of every selected row. */
export type SelectionEdit = {
  fieldKey: string;
  /** The column's header, for the confirmation. */
  columnName: string;
  /** Null clears the cells. */
  value: string | null;
  /** The value as the grid shows it (a list label, a table name). */
  valueText: string | null;
  /** The selected rows the user is asked to confirm. */
  count: number;
};

/**
 * An edit of a selected row, while more than one row is selected, goes to
 * the whole selection. A row outside the selection is edited alone, and so
 * is an edit that leaves the cell as it was.
 */
export function selectionEditOf(
  edit: CellEdit,
  selectedCount: number,
  columns: readonly DatasetGridColumn[] = [],
): SelectionEdit | null {
  const fieldKey = edit.colDef.field;
  const value = toPatchValue(edit.newValue);
  const isUnchanged = (value ?? "") === cellText(edit.oldValue).trim();
  if (
    !fieldKey ||
    isUnchanged ||
    selectedCount < 2 ||
    edit.data[MARIO_SELECTED_COLUMN] !== true
  ) {
    return null;
  }
  return {
    fieldKey,
    columnName: edit.colDef.headerName ?? fieldKey,
    value,
    valueText: value === null ? null : labelOf(columns, fieldKey, value),
    count: selectedCount,
  };
}

/** The name a column shows for a stored value; the value itself if none. */
function labelOf(
  columns: readonly DatasetGridColumn[],
  fieldKey: string,
  value: string,
): string {
  const column = columns.find((each) => each.id === fieldKey);
  const labels = column?.value_labels ?? column?.edit?.labels;
  return labels?.[value] ?? value;
}
