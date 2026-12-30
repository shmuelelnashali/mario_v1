import type { FilterModel, IServerSideDatasource } from "ag-grid-community";

import type { RowsRequest, RowsResponse, ViewFilter } from "@/entities/dataset";

import { combineFilterModels } from "../model/combine-filter-models";
import { filterKey } from "../model/filter-key";

type KeysetRow = { mario_cursor: string };

/** One key per filter on screen: another area is another ordering too. */
function viewKey({ filterModel, areaId }: ViewFilter): string {
  return `${filterKey(filterModel)}|${areaId ?? ""}`;
}

/**
 * Paging state for one grid under one filter. A block's cursor is that of
 * the row just before it — the last row of the block before. It is
 * stored as a promise, so a block requested while the one before it is still
 * loading (a page of 200 over blocks of 100) waits for that id instead of
 * falling back to the server's slower cursor search.
 */
type PagingState = {
  filterKey: string;
  /** Block start row → the cursor that opens it (null: unknown). */
  cursors: Map<number, Promise<string | null>>;
  /** Filtered total; asked for once per filter, then reused. */
  total: number | null;
};

function freshState(key: string): PagingState {
  return { filterKey: key, cursors: new Map(), total: null };
}

type CreateDatasourceOptions<TRow> = {
  fetchRows: (request: RowsRequest) => Promise<RowsResponse<TRow>>;
  /** Read at request time, so it never depends on filter event ordering. */
  getPeerFilterModel: () => FilterModel;
  /** The area drawn on the map, read at request time like the peer's filter. */
  getAreaId: () => string | null;
};

export type KeysetDatasource<TRow> = IServerSideDatasource<TRow> & {
  /**
   * Open the block at `startRow` by keyset under `filterModel` — for a jump
   * whose cursor the server already worked out (a row picked on the map).
   */
  seedCursor(view: ViewFilter, startRow: number, cursor: string): void;
  /**
   * Forget the cursors and the total: a write changed which rows the filter
   * on screen matches.
   */
  reset(): void;
};

/**
 * Keyset paging over AG Grid's server-side row model: each block is read
 * after the previous block's last id (constant cost at any depth), and the
 * total is counted once per filter rather than with every page.
 */
export function createDatasource<TRow extends KeysetRow>({
  fetchRows,
  getPeerFilterModel,
  getAreaId,
}: CreateDatasourceOptions<TRow>): KeysetDatasource<TRow> {
  let state = freshState("");

  // A new filter is a new ordering: its cursors and total start over.
  const stateFor = (view: ViewFilter): PagingState => {
    const key = viewKey(view);
    if (state.filterKey !== key) {
      state = freshState(key);
    }
    return state;
  };

  return {
    getRows(params) {
      const { startRow = 0, endRow = startRow, filterModel } = params.request;
      const combined = combineFilterModels(getPeerFilterModel(), filterModel);
      const areaId = getAreaId();
      const paging = stateFor({ filterModel: combined, areaId });
      const after =
        startRow === 0
          ? Promise.resolve(null)
          : (paging.cursors.get(startRow) ?? Promise.resolve(null));
      // Settles with this block's last id: the cursor of the block after it.
      const next = Promise.withResolvers<string | null>();
      paging.cursors.set(endRow, next.promise);

      after
        .then((cursor) =>
          fetchRows({
            startRow,
            endRow,
            filterModel: combined,
            areaId,
            after: cursor,
            includeTotal: paging.total === null,
          }),
        )
        .then(({ rows, lastRow }) => {
          if (lastRow !== null) {
            paging.total = lastRow;
          }
          // A short block is the last one: nothing follows it.
          const isFull = rows.length === endRow - startRow;
          next.resolve(isFull ? (rows.at(-1)?.mario_cursor ?? null) : null);
          params.success({
            rowData: rows,
            rowCount: paging.total ?? undefined,
          });
        })
        .catch(() => {
          next.resolve(null);
          params.fail();
        });
    },

    seedCursor(view, startRow, cursor) {
      stateFor(view).cursors.set(startRow, Promise.resolve(cursor));
    },

    reset() {
      state = freshState("");
    },
  };
}
