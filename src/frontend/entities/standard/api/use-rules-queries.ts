"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchFieldRules } from "./field-rules-api";
import { fetchRules } from "./rules-api";
import {
  fieldRulesQueryKey,
  rulesQueryKey,
  tableRoutesQueryKey,
  transformsQueryKey,
} from "./standard-keys";
import { fetchTableRoutes } from "./table-routes-api";
import { fetchTransforms } from "./transforms-api";

const CATALOG_STALE_MS = 5 * 60_000;

export function useTransforms() {
  return useQuery({
    queryKey: transformsQueryKey,
    queryFn: fetchTransforms,
    select: (data) => data.items,
    staleTime: CATALOG_STALE_MS,
  });
}

/** Every library rule; callers split checks and fills by `action`. */
export function useRules() {
  return useQuery({
    queryKey: rulesQueryKey,
    queryFn: fetchRules,
    select: (data) => data.items,
  });
}

export function useFieldRules(catalogId: string) {
  return useQuery({
    queryKey: fieldRulesQueryKey(catalogId),
    queryFn: () => fetchFieldRules({ catalogId }),
    select: (data) => data.items,
  });
}

export function useTableRoutes(catalogId: string) {
  return useQuery({
    queryKey: tableRoutesQueryKey(catalogId),
    queryFn: () => fetchTableRoutes({ catalogId }),
    select: (data) => data.items,
  });
}
