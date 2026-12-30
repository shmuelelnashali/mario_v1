"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  createFieldRule,
  deleteFieldRule,
  patchFieldRule,
  type CreateFieldRuleBody,
  type PatchFieldRuleBody,
} from "./field-rules-api";
import {
  copyRule,
  createRule,
  deleteRule,
  patchRule,
  type CreateRuleBody,
  type PatchRuleBody,
} from "./rules-api";
import { catalogStandardQueryKey, rulesQueryKey } from "./standard-keys";
import {
  createTableRoute,
  deleteTableRoute,
  patchTableRoute,
  type CreateTableRouteBody,
  type PatchTableRouteBody,
} from "./table-routes-api";

function useInvalidateRules() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: rulesQueryKey });
}

function useInvalidateStandard(catalogId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: catalogStandardQueryKey(catalogId),
    });
}

export function useCreateRule() {
  const invalidate = useInvalidateRules();
  return useMutation({
    mutationFn: (body: CreateRuleBody) => createRule(body),
    onSuccess: invalidate,
  });
}

export function usePatchRule() {
  const invalidate = useInvalidateRules();
  return useMutation({
    mutationFn: (input: {
      ruleId: string;
      body: PatchRuleBody;
      rowVersion: number;
    }) => patchRule(input),
    onSuccess: invalidate,
  });
}

export function useDeleteRule() {
  const invalidate = useInvalidateRules();
  return useMutation({
    mutationFn: (input: { ruleId: string }) => deleteRule(input),
    onSuccess: invalidate,
  });
}

export function useCopyRule() {
  const invalidate = useInvalidateRules();
  return useMutation({
    mutationFn: (ruleId: string) => copyRule(ruleId),
    onSuccess: invalidate,
  });
}

type CatalogScope = { catalogId: string };

export function useCreateFieldRule(scope: CatalogScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (body: CreateFieldRuleBody) =>
      createFieldRule({ ...scope, body }),
    onSuccess: invalidate,
  });
}

export function usePatchFieldRule(scope: CatalogScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (input: {
      id: string;
      body: PatchFieldRuleBody;
      rowVersion: number;
    }) => patchFieldRule({ ...scope, ...input }),
    onSuccess: invalidate,
  });
}

export function useDeleteFieldRule(scope: CatalogScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (input: { id: string }) =>
      deleteFieldRule({ ...scope, ...input }),
    onSuccess: invalidate,
  });
}

export function useCreateTableRoute(scope: CatalogScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (body: CreateTableRouteBody) =>
      createTableRoute({ ...scope, body }),
    onSuccess: invalidate,
  });
}

export function usePatchTableRoute(scope: CatalogScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (input: {
      id: string;
      body: PatchTableRouteBody;
      rowVersion: number;
    }) => patchTableRoute({ ...scope, ...input }),
    onSuccess: invalidate,
  });
}

export function useDeleteTableRoute(scope: CatalogScope) {
  const invalidate = useInvalidateStandard(scope.catalogId);
  return useMutation({
    mutationFn: (input: { id: string }) =>
      deleteTableRoute({ ...scope, ...input }),
    onSuccess: invalidate,
  });
}
