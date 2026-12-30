"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchMe } from "./me-api";
import { meQueryKey } from "./me-keys";
import { useHasMounted } from "@/shared/lib/use-has-mounted";

const ME_STALE_MS = 60_000;

/**
 * The signed-in user. The server never renders it, so it also reads as pending
 * while a tree hydrates: the shell may have cached the answer before a page
 * below it hydrates, and permission-gated controls would not match the HTML.
 */
export function useMe() {
  const hasMounted = useHasMounted();
  const query = useQuery({
    queryKey: meQueryKey,
    queryFn: fetchMe,
    staleTime: ME_STALE_MS,
  });
  return {
    data: hasMounted ? query.data : undefined,
    isPending: !hasMounted || query.isPending,
    isError: hasMounted && query.isError,
    refetch: query.refetch,
  };
}
