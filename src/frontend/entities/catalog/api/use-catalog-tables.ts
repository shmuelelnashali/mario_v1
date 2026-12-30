"use client";

import { useQuery } from "@tanstack/react-query";

import { catalogTablesQueryKey } from "./catalog-keys";
import { fetchCatalogTables, type CatalogTableList } from "./catalogs-api";

type UseCatalogTablesOptions = {
  includeArchived?: boolean;
  initialData?: CatalogTableList;
};

export function useCatalogTables(
  catalogId: string,
  options?: UseCatalogTablesOptions,
) {
  const shouldIncludeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: catalogTablesQueryKey(catalogId, {
      includeArchived: shouldIncludeArchived,
    }),
    queryFn: () =>
      fetchCatalogTables(catalogId, { includeArchived: shouldIncludeArchived }),
    select: (data) => data.items,
    initialData: options?.initialData,
  });
}
