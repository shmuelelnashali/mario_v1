import type { QueryClient, QueryKey } from "@tanstack/react-query";

import { ApiProblemError } from "./problem";

/** On 412, drop cached data under `queryKey` so the next render uses a fresh row_version. */
export function invalidateOnStale(
  queryClient: QueryClient,
  error: unknown,
  queryKey: QueryKey,
): boolean {
  if (!(error instanceof ApiProblemError) || error.status !== 412) {
    return false;
  }
  void queryClient.invalidateQueries({ queryKey });
  return true;
}
