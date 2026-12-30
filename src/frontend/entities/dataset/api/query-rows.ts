import { configureApiClient } from "@/shared/api/client";
import {
  datasetsQueryEnrichmentRows,
  datasetsQueryRawRows,
} from "@/shared/api/generated";
import type {
  ColumnFilter,
  DatasetRow,
  RowsQueryBody,
} from "@/shared/api/generated";

export type { ColumnFilter, DatasetRow };

/** Column id → filter; the server applies it to the joined working view. */
export type RowsFilterModel = Record<string, ColumnFilter>;

/**
 * The filter on screen: the grids' column filters and the area drawn on the
 * map (by id; null when none). Rows, counts and "select all" all read both.
 */
export type ViewFilter = {
  filterModel: RowsFilterModel;
  areaId: string | null;
};

export type RowsRequest = {
  startRow: number;
  endRow: number;
  filterModel: RowsFilterModel;
  areaId: string | null;
  /** Keyset cursor: mario_id of the row just before startRow, when known. */
  after: string | null;
  /** Ask for the filtered total too — a scan, so once per filter. */
  includeTotal: boolean;
};

export type RowsResponse<TRow> = {
  rows: TRow[];
  /** Total rows matching the filter (both tables agree); null unless asked. */
  lastRow: number | null;
};

function toBody(request: RowsRequest): RowsQueryBody {
  return {
    start_row: request.startRow,
    end_row: request.endRow,
    filter_model: request.filterModel,
    area_id: request.areaId,
    after: request.after,
    include_total: request.includeTotal,
  };
}

export async function fetchRawRows(
  datasetId: string,
  request: RowsRequest,
): Promise<RowsResponse<DatasetRow>> {
  configureApiClient();
  const result = await datasetsQueryRawRows({
    path: { datasetId },
    body: toBody(request),
  });
  if (result.error || !result.data) {
    throw new Error("Failed to load raw rows");
  }
  return { rows: result.data.rows, lastRow: result.data.last_row };
}

export async function fetchEnrichmentRows(
  datasetId: string,
  request: RowsRequest,
): Promise<RowsResponse<DatasetRow>> {
  configureApiClient();
  const result = await datasetsQueryEnrichmentRows({
    path: { datasetId },
    body: toBody(request),
  });
  if (result.error || !result.data) {
    throw new Error("Failed to load enrichment rows");
  }
  return { rows: result.data.rows, lastRow: result.data.last_row };
}
