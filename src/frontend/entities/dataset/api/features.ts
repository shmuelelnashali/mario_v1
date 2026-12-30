import { configureApiClient } from "@/shared/api/client";
import {
  datasetsGetFeature,
  datasetsIdentifyFeature,
} from "@/shared/api/generated";
import type { DatasetFeature } from "@/shared/api/generated";

export type { DatasetFeature };

/** A map click in EPSG:4326, with its slack in degrees. */
export type MapClick = {
  lon: number;
  lat: number;
  tolerance: number;
};

/** The mario_id of the feature under the click, or null for empty ground. */
export async function identifyFeature(
  datasetId: string,
  click: MapClick,
): Promise<string | null> {
  configureApiClient();
  const result = await datasetsIdentifyFeature({
    path: { datasetId },
    body: click,
  });
  if (result.error || !result.data) {
    throw new Error("Failed to identify the feature");
  }
  return result.data.mario_id;
}

export function datasetFeatureQueryKey(
  datasetId: string,
  marioId: string | null,
) {
  return ["datasets", datasetId, "features", marioId] as const;
}

/** One feature's geometry, bbox and raw columns. */
export async function fetchDatasetFeature(
  datasetId: string,
  marioId: string,
): Promise<DatasetFeature> {
  configureApiClient();
  const result = await datasetsGetFeature({
    path: { datasetId, marioId },
  });
  if (result.error || !result.data) {
    throw new Error("Failed to load the feature");
  }
  return result.data;
}
