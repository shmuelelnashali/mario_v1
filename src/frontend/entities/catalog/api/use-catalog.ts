"use client";

import { useQuery } from "@tanstack/react-query";

import { catalogQueryKey } from "./catalog-keys";
import { fetchCatalog, type Catalog } from "./catalogs-api";
import { CatalogsApiError } from "./catalogs-api-error";

const MAX_RETRIES = 1;

type UseCatalogOptions = {
  initialData?: Catalog;
};

export function useCatalog(catalogId: string, options?: UseCatalogOptions) {
  return useQuery({
    queryKey: catalogQueryKey(catalogId),
    queryFn: () => fetchCatalog(catalogId),
    initialData: options?.initialData,
    // A missing catalog stays missing; retrying only delays the not-found screen.
    retry: (failureCount, error) =>
      !(error instanceof CatalogsApiError && error.status === 404) &&
      failureCount < MAX_RETRIES,
  });
}
