"use client";

import { EllipsisVerticalIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { TeamLinkedCatalogsDialog } from "@/features/manage-team-catalogs";
import { DeleteTeamDialog, EditTeamDialog } from "@/features/manage-teams";
import type { Team } from "@/entities/team";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

const teamsCopy = copy.adminUsers.teams;

type OpenDialog = "edit" | "catalogs" | "delete" | null;

type TeamCardMenuProps = {
  team: Team;
  canManage: boolean;
};

export function TeamCardMenu({ team, canManage }: TeamCardMenuProps) {
  const router = useRouter();
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={`${teamsCopy.teamActions}: ${team.name}`}
            className="absolute end-1 top-1 z-10"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <EllipsisVerticalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onClick={(event) => event.stopPropagation()}
        >
          {canManage ? (
            <DropdownMenuItem onSelect={() => setOpenDialog("edit")}>
              {teamsCopy.editTeam}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onSelect={() => {
              router.push(
                `/admin/users?team_id=${encodeURIComponent(team.id)}`,
              );
            }}
          >
            {teamsCopy.teamMembers}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setOpenDialog("catalogs")}>
            {teamsCopy.linkedCatalogs}
          </DropdownMenuItem>
          {canManage ? (
            <DropdownMenuItem
              onSelect={() => setOpenDialog("delete")}
              variant="destructive"
            >
              {teamsCopy.deleteTeam}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {canManage ? (
        <EditTeamDialog
          onOpenChange={(open) => setOpenDialog(open ? "edit" : null)}
          open={openDialog === "edit"}
          teamId={team.id}
          teamName={team.name}
        />
      ) : null}
      <TeamLinkedCatalogsDialog
        canManageLinks={canManage}
        onOpenChange={(open) => setOpenDialog(open ? "catalogs" : null)}
        open={openDialog === "catalogs"}
        teamId={team.id}
      />
      {canManage ? (
        <DeleteTeamDialog
          onOpenChange={(open) => setOpenDialog(open ? "delete" : null)}
          open={openDialog === "delete"}
          teamId={team.id}
          teamName={team.name}
        />
      ) : null}
    </>
  );
}
