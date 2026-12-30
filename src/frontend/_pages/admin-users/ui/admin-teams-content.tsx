"use client";

import { useState } from "react";

import { TeamsCards } from "./teams-cards";
import { useMe } from "@/entities/session";
import { TeamsApiError, teamsErrorMessage, useTeams } from "@/entities/team";
import { CreateTeamDialog } from "@/features/manage-teams";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

const adminCopy = copy.adminUsers;

export function AdminTeamsContent() {
  const { data: me } = useMe();
  const isSuperAdmin = Boolean(me?.is_super_admin);
  const teamsQuery = useTeams();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  if (teamsQuery.isPending) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (teamsQuery.error) {
    return (
      <ErrorState
        description={teamsErrorMessage(teamsQuery.error)}
        onRetry={() => void teamsQuery.refetch()}
        title={adminCopy.teamsLoadError}
        traceId={
          teamsQuery.error instanceof TeamsApiError
            ? teamsQuery.error.traceId
            : undefined
        }
      />
    );
  }

  const teams = teamsQuery.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      {isSuperAdmin ? (
        <div className="flex justify-end">
          <Button onClick={() => setIsCreateOpen(true)} type="button">
            {adminCopy.teams.addTeam}
          </Button>
        </div>
      ) : null}

      {teams.length === 0 ? (
        <EmptyState
          description={adminCopy.teamsEmptyDescription}
          title={adminCopy.teamsEmpty}
        />
      ) : (
        <TeamsCards canManage={isSuperAdmin} teams={teams} />
      )}

      {isSuperAdmin ? (
        <CreateTeamDialog onOpenChange={setIsCreateOpen} open={isCreateOpen} />
      ) : null}
    </div>
  );
}
