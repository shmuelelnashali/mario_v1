import "server-only";

import { createHash } from "node:crypto";

import type { StoredCondition } from "@/core/physical";

import * as repo from "../repository";
import type { CreatedMapView, CreateMapViewBody } from "../schemas";
import { requireDatasetAccess } from "./access";
import { getDatasetWorkTables } from "./work-tables";

/**
 * Same table, condition and values, same id: one stored row per filter, and
 * tile URLs that repeat exactly, so Martin's and the browser's caches hold.
 */
function mapViewId(rawTable: string, condition: StoredCondition): string {
  const digest = createHash("sha256")
    .update(JSON.stringify([rawTable, condition.sql, condition.params]))
    .digest("hex");
  return `MVW-${digest.slice(0, 32)}`;
}

/**
 * Compile the filter on screen for the map's tiles and return the id they
 * carry. Seeing the rows is what it takes to see which of them match, so
 * view_datasets is the bar, as for the grids' own counts.
 */
export async function createDatasetMapView(
  request: Request,
  datasetId: string,
  body: CreateMapViewBody,
): Promise<CreatedMapView> {
  await requireDatasetAccess(request, datasetId, "view_datasets");
  const pair = await getDatasetWorkTables(datasetId);
  const condition = await repo.compileMapCondition(pair, {
    filterModel: body.filter_model,
    areaId: body.area_id ?? null,
  });
  if (!condition) {
    return { id: null };
  }
  const id = mapViewId(pair.rawTable, condition);
  await repo.upsertMapView({
    id,
    datasetId,
    rawTable: pair.rawTable,
    condition,
  });
  return { id };
}

/**
 * Drop the Dataset's map views with the rest of its work-DB state. No check
 * here: the deletion that calls it has already authorized the caller.
 */
export async function deleteDatasetMapViews(datasetId: string): Promise<void> {
  await repo.deleteDatasetMapViews(datasetId);
}
