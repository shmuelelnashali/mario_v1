"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { allCatalogsQueryKey } from "./catalog-keys";
import { withStructureConfirm } from "@/shared/lib/structure-confirm";
import {
  archiveCatalogTable,
  createCatalogTable,
  updateCatalogTable,
} from "./catalogs-api";
import type {
  CreateCatalogTableBody,
  PatchCatalogTableBody,
} from "@/shared/api/generated";

function useInvalidateCatalogs() {
  const queryClient = useQueryClient();
  // Table changes also move `table_count` on the catalog and the sidebar list.
  return () => queryClient.invalidateQueries({ queryKey: allCatalogsQueryKey });
}

export function useCreateCatalogTable(catalogId: string) {
  const invalidate = useInvalidateCatalogs();
  return useMutation({
    mutationFn: (body: CreateCatalogTableBody) =>
      withStructureConfirm((isConfirmed) =>
        createCatalogTable(catalogId, body, isConfirmed),
      ),
    onSuccess: invalidate,
  });
}

export function useUpdateCatalogTable(catalogId: string, tableId: string) {
  const invalidate = useInvalidateCatalogs();
  return useMutation({
    mutationFn: (input: { body: PatchCatalogTableBody; rowVersion: number }) =>
      updateCatalogTable({
        catalogId,
        tableId,
        body: input.body,
        rowVersion: input.rowVersion,
      }),
    onSuccess: invalidate,
  });
}

export function useArchiveCatalogTable(catalogId: string, tableId: string) {
  const invalidate = useInvalidateCatalogs();
  return useMutation({
    mutationFn: (input?: { rowVersion?: number }) =>
      archiveCatalogTable({
        catalogId,
        tableId,
        rowVersion: input?.rowVersion,
      }),
    onSuccess: invalidate,
  });
}
