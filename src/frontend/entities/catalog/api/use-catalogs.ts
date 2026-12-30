"use client";

import { useQuery } from "@tanstack/react-query";

import { catalogsQueryKey } from "./catalog-keys";
import { fetchCatalogs, type CatalogList } from "./catalogs-api";

type UseCatalogsOptions = {
  includeArchived?: boolean;
  initialData?: CatalogList;
};

export function useCatalogs(options?: UseCatalogsOptions) {
  const shouldIncludeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: catalogsQueryKey({ includeArchived: shouldIncludeArchived }),
    queryFn: () => fetchCatalogs({ includeArchived: shouldIncludeArchived }),
    select: (data) => data.items,
    initialData: options?.initialData,
  });
}
