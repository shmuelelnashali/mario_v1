import type { QueryClient } from "@tanstack/react-query";

import { catalogStandardQueryKey } from "../api/standard-keys";
import { invalidateOnStale } from "@/shared/api";

/** On 412, drop the catalog's cached standard so the next render has fresh row_versions. */
export function invalidateStandardOnStale(
  queryClient: QueryClient,
  error: unknown,
  catalogId: string,
): boolean {
  return invalidateOnStale(
    queryClient,
    error,
    catalogStandardQueryKey(catalogId),
  );
}
