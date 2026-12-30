/** Prefix of every catalog-related query; mutations invalidate by it. */
export const allCatalogsQueryKey = ["catalogs"] as const;

export function catalogsQueryKey(input?: { includeArchived?: boolean }) {
  return [
    "catalogs",
    "list",
    { includeArchived: Boolean(input?.includeArchived) },
  ] as const;
}

export function catalogQueryKey(catalogId: string) {
  return ["catalogs", "detail", catalogId] as const;
}

export function catalogTablesQueryKey(
  catalogId: string,
  input?: { includeArchived?: boolean },
) {
  return [
    "catalogs",
    "tables",
    catalogId,
    { includeArchived: Boolean(input?.includeArchived) },
  ] as const;
}
