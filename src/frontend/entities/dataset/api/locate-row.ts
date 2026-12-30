import { configureApiClient } from "@/shared/api/client";
import { datasetsLocateRow } from "@/shared/api/generated";

import type { RowsFilterModel } from "./query-rows";

export type RowLocation = {
  /** Zero-based index in the grids' order under the filter. */
  rowIndex: number;
  /** Keyset cursor that opens the page of `pageSize` holding the row. */
  pageCursor: string | null;
  /** The first grid row of the record that the filter shows. */
  rowId: string;
};

/**
 * Where a row sits in the grids' order under `filterModel`, and the cursor
 * that opens its page; null when the filter hides it.
 */
export type RowLookup = {
  marioId: string;
  filterModel: RowsFilterModel;
  areaId: string | null;
  /** Size of the blocks the grid pages in; picks which cursor comes back. */
  pageSize: number;
};

export async function locateRow(
  datasetId: string,
  { marioId, filterModel, areaId, pageSize }: RowLookup,
): Promise<RowLocation | null> {
  configureApiClient();
  const result = await datasetsLocateRow({
    path: { datasetId },
    body: {
      mario_id: marioId,
      filter_model: filterModel,
      area_id: areaId,
      page_size: pageSize,
    },
  });
  if (result.error || !result.data) {
    throw new Error("Failed to locate the row");
  }
  const { row_index: rowIndex, page_cursor: pageCursor } = result.data;
  const rowId = result.data.row_id;
  return rowIndex === null || rowId === null
    ? null
    : { rowIndex, pageCursor, rowId };
}
