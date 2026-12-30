/** Prefix of every query of one catalog's standard; mutations invalidate by it. */
export function catalogStandardQueryKey(catalogId: string) {
  return ["standard", catalogId] as const;
}

export function tableFieldsQueryKey(catalogId: string) {
  return [...catalogStandardQueryKey(catalogId), "fields"] as const;
}

export function fieldValuesQueryKey(catalogId: string, fieldId: string) {
  return [...catalogStandardQueryKey(catalogId), "values", fieldId] as const;
}

export function fieldNodesQueryKey(catalogId: string, fieldId: string) {
  return [...catalogStandardQueryKey(catalogId), "nodes", fieldId] as const;
}

/** Global catalog (not catalog-scoped): changes only with a server release. */
export const fieldTypesQueryKey = ["standard", "field-types"] as const;

export const transformsQueryKey = ["standard", "transforms"] as const;

/** The global rule library (checks and fills). */
export const rulesQueryKey = ["standard", "rules"] as const;

export function fieldRulesQueryKey(catalogId: string) {
  return [...catalogStandardQueryKey(catalogId), "field-rules"] as const;
}

export function tableRoutesQueryKey(catalogId: string) {
  return [...catalogStandardQueryKey(catalogId), "table-routes"] as const;
}

export function viewsQueryKey(catalogId: string) {
  return [...catalogStandardQueryKey(catalogId), "views"] as const;
}

export function viewWriteMutationKey(catalogId: string) {
  return [...viewsQueryKey(catalogId), "write"] as const;
}

/** Nested under the views key so saving a version refreshes it too. */
export function viewVersionsQueryKey(catalogId: string, viewId: string) {
  return [...viewsQueryKey(catalogId), viewId, "versions"] as const;
}
