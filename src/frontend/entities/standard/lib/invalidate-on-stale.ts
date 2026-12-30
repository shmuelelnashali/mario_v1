import type { QueryClient } from "@tanstack/react-query";

import { fieldDefinitionsQueryKey } from "../api/field-keys";
import { invalidateOnStale } from "@/shared/api";

/** On 412, drop cached field-definition data so the next render uses fresh row_version. */
export function invalidateFieldsOnStale(
  queryClient: QueryClient,
  error: unknown,
): boolean {
  return invalidateOnStale(queryClient, error, fieldDefinitionsQueryKey);
}
