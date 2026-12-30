import "server-only";

import { resolveStagingPair } from "@/core/physical";
import type { StagingSide } from "@/core/physical";
import type { SelectionRound } from "@/core/query";
import { filterIdFor } from "@/modules/filters/public";
import { assertCan } from "@/modules/identity/public";
import { loadStandardSnapshot } from "@/modules/standards/public";

import * as repo from "../repository";
import type { PairColumns, RowsWindow, SelectionKey } from "../repository";
import type {
  DatasetGridColumnsDto,
  DatasetRow,
  GridColumnEditDto,
  LocateRowBody,
  RowLocation,
  RowsPage,
  RowsQueryBody,
  SelectionRoundBody,
  SelectionRowBody,
  SelectionState,
  SelectionSummary,
  SelectionSummaryBody,
} from "../schemas";
import { requireDatasetAccess } from "./access";
import { getDataset } from "./dataset";
import { gridColumnEdits } from "./grid-column-edits";
import { TARGET_TABLE_FIELD } from "./target-cell";
import { getDatasetWorkTables } from "./work-tables";

/**
 * view_datasets on the Dataset's catalog, and who is asking. The selection is
 * the viewer's own state on top of the view, so seeing the rows is what it
 * takes to select them.
 */
async function authorizeView(
  request: Request,
  datasetId: string,
): Promise<SelectionKey> {
  const { user } = await requireDatasetAccess(
    request,
    datasetId,
    "view_datasets",
  );
  return { userId: user.id, datasetId };
}

async function queryDatasetRows(
  request: Request,
  query: { datasetId: string; side: StagingSide; body: RowsQueryBody },
): Promise<RowsPage<DatasetRow>> {
  const { datasetId, side, body } = query;
  const key = await authorizeView(request, datasetId);
  const [pair, { rounds }] = await Promise.all([
    getDatasetWorkTables(datasetId),
    repo.findSelection(key),
  ]);
  const window: RowsWindow = {
    offset: body.start_row,
    limit: body.end_row - body.start_row,
    filterModel: body.filter_model,
    areaId: body.area_id ?? null,
    after: body.after ?? null,
    includeTotal: body.include_total,
    selection: rounds,
  };
  return repo.findRows(pair, side, window);
}

export function queryDatasetRawRows(
  request: Request,
  datasetId: string,
  body: RowsQueryBody,
): Promise<RowsPage<DatasetRow>> {
  return queryDatasetRows(request, { datasetId, side: "raw", body });
}

export function queryDatasetEnrichmentRows(
  request: Request,
  datasetId: string,
  body: RowsQueryBody,
): Promise<RowsPage<DatasetRow>> {
  return queryDatasetRows(request, { datasetId, side: "enrichment", body });
}

/** Where a row sits in the grids under their current filter (map → table). */
export async function locateDatasetRow(
  request: Request,
  datasetId: string,
  body: LocateRowBody,
): Promise<RowLocation> {
  await authorizeView(request, datasetId);
  const position = await repo.locateRow(await getDatasetWorkTables(datasetId), {
    marioId: body.mario_id,
    filterModel: body.filter_model,
    areaId: body.area_id ?? null,
    pageSize: body.page_size,
  });
  return {
    row_index: position?.rowIndex ?? null,
    page_cursor: position?.pageCursor ?? null,
    row_id: position?.rowId ?? null,
  };
}

/** What a selection write answers: its revision, and the map's key to it. */
function selectionStateOf(saved: {
  rev: number;
  mapKey: string | null;
}): SelectionState {
  return { rev: saved.rev, map_key: saved.mapKey };
}

/**
 * Append a round, compiling the log for the map's tiles as it is saved: the
 * map then draws the same selection the grids show.
 */
async function appendRound(
  key: SelectionKey,
  round: SelectionRound,
): Promise<SelectionState> {
  const pair = await getDatasetWorkTables(key.datasetId);
  const saved = await repo.appendSelectionRound(key, round, async (rounds) => {
    const condition = await repo.compileMapSelection(pair, rounds);
    return condition ? { rawTable: pair.rawTable, condition } : null;
  });
  return selectionStateOf(saved);
}

/** The caller's selection as the map needs it, before any write of this visit. */
export async function getDatasetSelectionState(
  request: Request,
  datasetId: string,
): Promise<SelectionState> {
  const key = await authorizeView(request, datasetId);
  return selectionStateOf(await repo.findSelection(key));
}

/** "Select all" under the grids' filter: one round, stored as the filter itself. */
export async function addSelectionRound(
  request: Request,
  datasetId: string,
  body: SelectionRoundBody,
): Promise<SelectionState> {
  const key = await authorizeView(request, datasetId);
  return appendRound(key, {
    op: body.op,
    filter_model: body.filter_model,
    area_id: body.area_id ?? null,
  });
}

/** One row's checkbox. */
export async function toggleSelectionRow(
  request: Request,
  datasetId: string,
  body: SelectionRowBody,
): Promise<SelectionState> {
  const key = await authorizeView(request, datasetId);
  return appendRound(key, { op: body.op, ids: [body.row_id] });
}

/** Untick everything, from every round. */
export async function clearDatasetSelection(
  request: Request,
  datasetId: string,
): Promise<SelectionState> {
  const key = await authorizeView(request, datasetId);
  return selectionStateOf(await repo.clearSelection(key));
}

/** The counts the selection header and the "selected" pill are drawn from. */
export async function summarizeDatasetSelection(
  request: Request,
  datasetId: string,
  body: SelectionSummaryBody,
): Promise<SelectionSummary> {
  const key = await authorizeView(request, datasetId);
  const [pair, { rounds }] = await Promise.all([
    getDatasetWorkTables(datasetId),
    repo.findSelection(key),
  ]);
  return repo.countSelection(
    pair,
    { filterModel: body.filter_model, areaId: body.area_id ?? null },
    rounds,
  );
}

function toGridColumns(
  columns: PairColumns,
  edits: Map<string, GridColumnEditDto>,
  tableNames: Record<string, string>,
): DatasetGridColumnsDto {
  const toDto = (side: StagingSide) =>
    columns[side].map((column) => ({
      id: column.name,
      filter_id: filterIdFor(columns, side, column.name),
      kind: column.kind,
      edit: side === "enrichment" ? (edits.get(column.name) ?? null) : null,
      value_labels:
        side === "enrichment" && column.name === TARGET_TABLE_FIELD
          ? tableNames
          : null,
    }));
  return { raw: toDto("raw"), enrichment: toDto("enrichment") };
}

/** Grid columns for the Dataset workspace (RSC). Null when nothing was imported. */
export async function getDatasetGridColumns(
  datasetId: string,
): Promise<DatasetGridColumnsDto | null> {
  const dataset = await getDataset(datasetId);
  if (!dataset) {
    return null;
  }
  await assertCan({
    type: "particular",
    action: "view_datasets",
    catalogId: dataset.catalog_id,
  });
  const pair = await resolveStagingPair(datasetId);
  if (!pair) {
    return null;
  }
  const [columns, snapshot] = await Promise.all([
    repo.listPairColumns(pair),
    loadStandardSnapshot(dataset.catalog_id),
  ]);
  // The target table column shows each table's Hebrew name, not its id.
  const tableNames = Object.fromEntries(
    snapshot.tables.map((table) => [table.table_id, table.name]),
  );
  return toGridColumns(columns, gridColumnEdits(snapshot), tableNames);
}

/**
 * Drop every user's selection on the Dataset with the rest of its work-DB
 * state. No check here: the deletion that calls it has already authorized.
 */
export async function deleteDatasetSelections(
  datasetId: string,
): Promise<void> {
  await repo.deleteDatasetSelections(datasetId);
}
