"use client";

import { useQuery } from "@tanstack/react-query";

import { fieldDefinitionsQueryKey } from "./field-keys";
import { fetchFieldDefinitions, type FieldDefinitionList } from "./fields-api";

type UseFieldDefinitionsOptions = {
  initialData?: FieldDefinitionList;
};

export function useFieldDefinitions(options?: UseFieldDefinitionsOptions) {
  return useQuery({
    queryKey: fieldDefinitionsQueryKey,
    queryFn: fetchFieldDefinitions,
    select: (data) => data.items,
    initialData: options?.initialData,
  });
}
