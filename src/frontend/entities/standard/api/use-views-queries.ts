"use client";

import { useQuery } from "@tanstack/react-query";

import { viewsQueryKey, viewVersionsQueryKey } from "./standard-keys";
import {
  fetchCatalogViews,
  fetchCatalogViewVersions,
  type CatalogView,
} from "./views-api";

type UseCatalogViewsOptions = {
  initialData?: { items: CatalogView[] };
};

export function useCatalogViews(
  catalogId: string,
  options?: UseCatalogViewsOptions,
) {
  return useQuery({
    queryKey: viewsQueryKey(catalogId),
    queryFn: () => fetchCatalogViews({ catalogId }),
    select: (data) => data.items,
    initialData: options?.initialData,
  });
}

export function useCatalogViewVersions(input: {
  catalogId: string;
  viewId: string | undefined;
}) {
  const { catalogId, viewId = "" } = input;
  return useQuery({
    queryKey: viewVersionsQueryKey(catalogId, viewId),
    queryFn: () => fetchCatalogViewVersions({ catalogId, viewId }),
    select: (data) => data.items,
    enabled: input.viewId !== undefined,
    // Editing and deleting must start from the current history.
    refetchOnMount: "always",
  });
}
