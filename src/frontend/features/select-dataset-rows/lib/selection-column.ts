import type { ColDef } from "ag-grid-community";

import { MARIO_SELECTED_COLUMN } from "@/entities/dataset";
import type { DatasetRow } from "@/entities/dataset";

import { SelectCell } from "../ui/select-cell";
import { SelectHeader } from "../ui/select-header";

/**
 * The selection as a DATA column, not AG Grid's row selection: the grid holds
 * one page, while the selection may cover millions of rows it never loaded,
 * so the answer has to come from the server with each row. Both renderers
 * reach the live selection through the grid's `context` (SelectionGridContext).
 */
const selectionColumn: ColDef<DatasetRow> = {
  colId: MARIO_SELECTED_COLUMN,
  field: MARIO_SELECTED_COLUMN,
  headerComponent: SelectHeader,
  cellRenderer: SelectCell,
  width: 40,
  minWidth: 40,
  maxWidth: 40,
  flex: 0,
  sortable: false,
  filter: false,
  resizable: false,
  suppressHeaderMenuButton: true,
  // Not a column to hide or move: out of the column chooser, and locked.
  suppressColumnsToolPanel: true,
  lockVisible: true,
  suppressMovable: true,
  // Physical sides, even under enableRtl: AG Grid sticks "left" to the left
  // edge. "right" keeps the box where an RTL grid starts — its first column.
  pinned: "right",
  lockPinned: true,
  cellStyle: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
};

/** The selection column first, then the table's own columns. */
export function withSelectionColumn(
  columns: ColDef<DatasetRow>[],
): ColDef<DatasetRow>[] {
  return [selectionColumn, ...columns];
}
