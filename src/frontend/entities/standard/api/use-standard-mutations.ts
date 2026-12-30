"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  createFieldNode,
  createFieldValue,
  deleteFieldNode,
  deleteFieldValue,
  patchFieldValue,
} from "./hierarchy-api";
import { catalogStandardQueryKey } from "./standard-keys";
import { withStructureConfirm } from "@/shared/lib/structure-confirm";
import {
  createTableField,
  deleteTableField,
  patchTableField,
} from "./table-fields-api";
import type {
  CreateTableFieldBody,
  CreateTableFieldNodeBody,
  CreateTableFieldValueBody,
  PatchTableFieldBody,
  PatchTableFieldValueBody,
} from "@/shared/api/generated";

/** Every standard mutation drops the catalog's cached standard data (rows move together). */
function useInvalidateStandard(catalogId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: catalogStandardQueryKey(catalogId),
    });
}

type CatalogScope = { catalogId: string };

export function useCreateTableField({ catalogId }: CatalogScope) {
  const invalidate = useInvalidateStandard(catalogId);
  return useMutation({
    mutationFn: (body: CreateTableFieldBody) =>
      withStructureConfirm((confirmStructureChange) =>
        createTableField({ catalogId, body, confirmStructureChange }),
      ),
    onSuccess: invalidate,
  });
}

export function usePatchTableField({ catalogId }: CatalogScope) {
  const invalidate = useInvalidateStandard(catalogId);
  return useMutation({
    mutationFn: (input: {
      fieldId: string;
      body: PatchTableFieldBody;
      rowVersion: number;
    }) =>
      withStructureConfirm((confirmStructureChange) =>
        patchTableField({ catalogId, ...input, confirmStructureChange }),
      ),
    onSuccess: invalidate,
  });
}

export function useDeleteTableField({ catalogId }: CatalogScope) {
  const invalidate = useInvalidateStandard(catalogId);
  return useMutation({
    mutationFn: (input: { fieldId: string; rowVersion: number }) =>
      withStructureConfirm((confirmStructureChange) =>
        deleteTableField({ catalogId, ...input, confirmStructureChange }),
      ),
    onSuccess: invalidate,
  });
}

type FieldScope = CatalogScope & { fieldId: string };

export function useCreateFieldValue(scope: FieldScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (body: CreateTableFieldValueBody) =>
      createFieldValue({ ...scope, body }),
    onSuccess: invalidate,
  });
}

export function usePatchFieldValue(scope: FieldScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (input: {
      valueId: string;
      body: PatchTableFieldValueBody;
      rowVersion: number;
    }) => patchFieldValue({ ...scope, ...input }),
    onSuccess: invalidate,
  });
}

export function useDeleteFieldValue(scope: FieldScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (input: { valueId: string; rowVersion: number }) =>
      deleteFieldValue({ ...scope, ...input }),
    onSuccess: invalidate,
  });
}

export function useCreateFieldNode(scope: FieldScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (body: CreateTableFieldNodeBody) =>
      createFieldNode({ ...scope, body }),
    onSuccess: invalidate,
  });
}

export function useDeleteFieldNode(scope: FieldScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (input: { nodeId: string; rowVersion: number }) =>
      deleteFieldNode({ ...scope, ...input }),
    onSuccess: invalidate,
  });
}
