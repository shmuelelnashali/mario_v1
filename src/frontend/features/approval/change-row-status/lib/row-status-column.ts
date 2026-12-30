import type { ColDef } from "ag-grid-community";

import type { DatasetRow, RowPermissions } from "@/entities/dataset";
import { copy } from "@/shared/copy";

import { RowStatusCell } from "../ui/row-status-cell";

const rowStatusColumn: ColDef<DatasetRow> = {
  colId: "row_status_actions",
  headerName: copy.processing.rowStatus.header,
  cellRenderer: RowStatusCell,
  width: 150,
  flex: 0,
  sortable: false,
  filter: false,
  suppressHeaderMenuButton: true,
  suppressColumnsToolPanel: true,
  lockVisible: true,
  suppressMovable: true,
  // Beside the selection box, at the RTL grid's start (see selection-column).
  pinned: "right",
  lockPinned: true,
};

/** The row's buttons first; no column for a user who may move no row. */
export function withRowStatusColumn(
  columns: ColDef<DatasetRow>[],
  { canEdit, canApprove }: RowPermissions,
): ColDef<DatasetRow>[] {
  return canEdit || canApprove ? [rowStatusColumn, ...columns] : columns;
}
