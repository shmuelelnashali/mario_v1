"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";

import { usersListQueryKey, type UsersListQuery } from "./user-keys";
import { fetchUsers } from "./users-api";

type UseUsersOptions = {
  query?: UsersListQuery;
  enabled?: boolean;
};

export function useUsers(options?: UseUsersOptions) {
  const query = options?.query ?? {};
  return useInfiniteQuery({
    queryKey: usersListQueryKey(query),
    queryFn: ({ pageParam }) =>
      fetchUsers({
        ...query,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    select: (data) => data.pages.flatMap((page) => page.items),
  });
}
