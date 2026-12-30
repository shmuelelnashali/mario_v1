"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { allCatalogsQueryKey, catalogQueryKey } from "./catalog-keys";
import { archiveCatalog, createCatalog, updateCatalog } from "./catalogs-api";
import type {
  CreateCatalogBody,
  PatchCatalogBody,
} from "@/shared/api/generated";

function useInvalidateCatalogs() {
  const queryClient = useQueryClient();
  return (catalogId?: string) => {
    void queryClient.invalidateQueries({ queryKey: allCatalogsQueryKey });
    if (catalogId) {
      void queryClient.invalidateQueries({
        queryKey: catalogQueryKey(catalogId),
      });
    }
  };
}

export function useCreateCatalog() {
  const invalidate = useInvalidateCatalogs();
  return useMutation({
    mutationFn: (body: CreateCatalogBody) => createCatalog(body),
    onSuccess: (catalog) => invalidate(catalog.id),
  });
}

export function useUpdateCatalog(catalogId: string) {
  const invalidate = useInvalidateCatalogs();
  return useMutation({
    mutationFn: (input: { body: PatchCatalogBody; rowVersion: number }) =>
      updateCatalog({
        catalogId,
        body: input.body,
        rowVersion: input.rowVersion,
      }),
    onSuccess: () => invalidate(catalogId),
  });
}

export function useArchiveCatalog(catalogId: string) {
  const invalidate = useInvalidateCatalogs();
  return useMutation({
    mutationFn: (input?: { rowVersion?: number }) =>
      archiveCatalog({ catalogId, rowVersion: input?.rowVersion }),
    onSuccess: () => invalidate(catalogId),
  });
}
