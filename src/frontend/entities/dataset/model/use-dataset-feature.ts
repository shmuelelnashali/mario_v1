"use client";

import { skipToken, useQuery } from "@tanstack/react-query";

import { datasetFeatureQueryKey, fetchDatasetFeature } from "../api/features";

/** One feature by mario_id; idle (no request) while `marioId` is null. */
export function useDatasetFeature(datasetId: string, marioId: string | null) {
  return useQuery({
    queryKey: datasetFeatureQueryKey(datasetId, marioId),
    queryFn: marioId
      ? () => fetchDatasetFeature(datasetId, marioId)
      : skipToken,
  });
}
