import type { QueryClient } from "@tanstack/react-query";

import { allCatalogsQueryKey } from "../api/catalog-keys";
import { invalidateOnStale } from "@/shared/api";

/** On 412, drop cached catalog data so the next render uses fresh row_version. */
export function invalidateCatalogsOnStale(
  queryClient: QueryClient,
  error: unknown,
): boolean {
  return invalidateOnStale(queryClient, error, allCatalogsQueryKey);
}
