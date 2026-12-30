import "server-only";

import { eq } from "drizzle-orm";

import { mapViews } from "@/core/db/schema/work";
import { getWorkDb } from "@/core/db/work";
import {
  stagingAreaSql,
  stagingFilterTargetSql,
  stagingHasWorkRowSql,
  stagingRowIdSql,
  storedConditionOf,
  TILE_SELECTION_PARAMS,
} from "@/core/physical";
import type { StagingPair, StoredCondition } from "@/core/physical";
import { compileSelection } from "@/core/query";
import type { FilterColumns, FilterModel, SelectionRound } from "@/core/query";
import { filterColumnsFor, filterIdFor } from "@/modules/filters/public";

import { listPairColumns, viewFilterSql } from "./rows";
import type { PairColumns } from "./rows";

/** The raw side's filter columns, under the ids the grids send. */
function rawFilterColumns(columns: PairColumns): FilterColumns {
  const allowed: Record<string, FilterColumns[string]> = {};
  for (const column of columns.raw) {
    allowed[filterIdFor(columns, "raw", column.name)] = {
      column: stagingFilterTargetSql("raw", column),
      kind: column.kind,
    };
  }
  return allowed;
}

/**
 * The filter on screen as a condition on one raw row `r` — what the map's
 * tiles draw — compiled by the same code as the grids' filter. A filter on
 * raw columns (and a drawn area, matched against `r.geom`) reads the row
 * itself; one naming a work column asks whether any of the row's work rows
 * meets it. Null when nothing filters: every feature then matches.
 */
export async function compileMapCondition(
  pair: StagingPair,
  view: { filterModel: FilterModel; areaId: string | null },
): Promise<StoredCondition | null> {
  const columns = await listPairColumns(pair);
  const raw = rawFilterColumns(columns);
  const isRawOnly = Object.keys(view.filterModel).every((id) =>
    Object.hasOwn(raw, id),
  );
  if (isRawOnly) {
    const condition = viewFilterSql(raw, view.filterModel, view.areaId);
    return condition ? storedConditionOf(condition) : null;
  }
  const condition = viewFilterSql(
    filterColumnsFor(columns),
    view.filterModel,
    view.areaId,
  );
  return condition
    ? storedConditionOf(stagingHasWorkRowSql(pair.enrichmentTable, condition))
    : null;
}

/**
 * A selection as a condition on one raw row `r`, for the map's tiles: the
 * feature is picked when any of its work rows is selected. The rounds are
 * compiled by the same code as the grids' `mario_selected`, and their values
 * read from the tile query's selection parameter. Null when the log is empty:
 * nothing is selected, and the tiles need no condition at all.
 */
export async function compileMapSelection(
  pair: StagingPair,
  rounds: readonly SelectionRound[],
): Promise<StoredCondition | null> {
  if (rounds.length === 0) {
    return null;
  }
  const columns = await listPairColumns(pair);
  const selected = compileSelection(rounds, {
    columns: filterColumnsFor(columns),
    rowId: stagingRowIdSql(),
    areaSql: stagingAreaSql,
  });
  return storedConditionOf(
    stagingHasWorkRowSql(pair.enrichmentTable, selected),
    TILE_SELECTION_PARAMS,
  );
}

/** Store a map view; one already stored under its id (a hash) is kept. */
export async function upsertMapView(input: {
  id: string;
  datasetId: string;
  rawTable: string;
  condition: StoredCondition;
}): Promise<void> {
  await getWorkDb()
    .insert(mapViews)
    .values({
      id: input.id,
      datasetId: input.datasetId,
      rawTable: input.rawTable,
      predicate: input.condition.sql,
      params: input.condition.params,
    })
    .onConflictDoNothing({ target: mapViews.id });
}

/** Every map view of a Dataset, when the Dataset itself is deleted. */
export async function deleteDatasetMapViews(datasetId: string): Promise<void> {
  await getWorkDb().delete(mapViews).where(eq(mapViews.datasetId, datasetId));
}
