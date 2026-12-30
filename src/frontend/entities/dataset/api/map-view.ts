import { configureApiClient } from "@/shared/api/client";
import { datasetsCreateMapView } from "@/shared/api/generated";

import type { ViewFilter } from "./query-rows";

/**
 * Have the server compile the filter on screen for the map's tiles. Returns
 * the id the tile URLs carry as `?view=`, or null when nothing filters.
 */
export async function createMapView(
  datasetId: string,
  { filterModel, areaId }: ViewFilter,
): Promise<string | null> {
  configureApiClient();
  const result = await datasetsCreateMapView({
    path: { datasetId },
    body: { filter_model: filterModel, area_id: areaId },
  });
  if (result.error || !result.data) {
    throw new Error("Failed to compile the map view");
  }
  return result.data.id;
}
