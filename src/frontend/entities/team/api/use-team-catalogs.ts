"use client";

import { useQuery } from "@tanstack/react-query";

import { teamCatalogsQueryKey } from "./team-keys";
import { fetchTeamCatalogs } from "./teams-api";

type UseTeamCatalogsOptions = {
  teamId: string | null;
  enabled?: boolean;
};

export function useTeamCatalogs(options: UseTeamCatalogsOptions) {
  const teamId = options.teamId;
  return useQuery({
    queryKey: teamCatalogsQueryKey(teamId ?? ""),
    queryFn: () => {
      if (!teamId) {
        throw new Error("teamId is required");
      }
      return fetchTeamCatalogs(teamId);
    },
    select: (data) => data.items,
    enabled: Boolean(teamId) && (options.enabled ?? true),
  });
}
