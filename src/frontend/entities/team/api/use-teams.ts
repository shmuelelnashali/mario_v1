"use client";

import { useQuery } from "@tanstack/react-query";

import { teamsListQueryKey } from "./team-keys";
import { fetchTeams } from "./teams-api";

type UseTeamsOptions = {
  enabled?: boolean;
};

export function useTeams(options?: UseTeamsOptions) {
  return useQuery({
    queryKey: teamsListQueryKey(),
    queryFn: fetchTeams,
    select: (data) => data.items,
    enabled: options?.enabled ?? true,
  });
}
