"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchSelectionTiles } from "@/entities/dataset";
import type { SelectionTiles } from "@/entities/dataset";

import { selectionQueryKey } from "./selection-query-key";

/**
 * The selection as the map's tiles name it, or null when nothing is selected
 * (or not read yet). Under the selection's query key, so every write — from
 * the grids' boxes — fetches it again, and its new revision redraws the map.
 */
export function useSelectionTiles(datasetId: string): SelectionTiles | null {
  const { data } = useQuery({
    queryKey: [...selectionQueryKey(datasetId), "tiles"],
    queryFn: () => fetchSelectionTiles(datasetId),
  });
  return data ?? null;
}
