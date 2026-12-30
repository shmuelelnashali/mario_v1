"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchFieldTypes } from "./field-types-api";
import { fetchFieldNodes, fetchFieldValues } from "./hierarchy-api";
import {
  fieldNodesQueryKey,
  fieldTypesQueryKey,
  fieldValuesQueryKey,
  tableFieldsQueryKey,
} from "./standard-keys";
import { fetchTableFields, type TableFieldList } from "./table-fields-api";

const CATALOG_STALE_MS = 5 * 60_000;

type UseTableFieldsOptions = {
  initialData?: TableFieldList;
};

export function useTableFields(
  catalogId: string,
  options?: UseTableFieldsOptions,
) {
  return useQuery({
    queryKey: tableFieldsQueryKey(catalogId),
    queryFn: () => fetchTableFields({ catalogId }),
    select: (data) => data.items,
    initialData: options?.initialData,
  });
}

type FieldScope = {
  catalogId: string;
  fieldId: string | undefined;
};

export function useFieldValues({ catalogId, fieldId }: FieldScope) {
  return useQuery({
    queryKey: fieldValuesQueryKey(catalogId, fieldId ?? ""),
    queryFn: () => fetchFieldValues({ catalogId, fieldId: fieldId ?? "" }),
    enabled: fieldId !== undefined,
  });
}

export function useFieldNodes({ catalogId, fieldId }: FieldScope) {
  return useQuery({
    queryKey: fieldNodesQueryKey(catalogId, fieldId ?? ""),
    queryFn: () => fetchFieldNodes({ catalogId, fieldId: fieldId ?? "" }),
    enabled: fieldId !== undefined,
  });
}

export function useFieldTypes() {
  return useQuery({
    queryKey: fieldTypesQueryKey,
    queryFn: fetchFieldTypes,
    staleTime: CATALOG_STALE_MS,
  });
}
