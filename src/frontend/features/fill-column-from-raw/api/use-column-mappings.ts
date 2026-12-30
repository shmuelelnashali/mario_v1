"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchColumnMappings } from "./column-mappings";

export const columnMappingsKey = (datasetId: string) =>
  ["datasets", datasetId, "column-mappings"] as const;

/** The Dataset's recorded column mappings (headers and the fill dialog). */
export function useColumnMappings(datasetId: string) {
  return useQuery({
    queryKey: columnMappingsKey(datasetId),
    queryFn: () => fetchColumnMappings(datasetId),
  });
}
