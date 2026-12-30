"use client";

import { TeamCardMenu } from "./team-card-menu";
import type { Team } from "@/entities/team";
import { copy } from "@/shared/copy";
import { Card, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

const adminCopy = copy.adminUsers;

function formatCreatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("he-IL", { dateStyle: "short" }).format(date);
}

type TeamsCardsProps = {
  teams: readonly Team[];
  canManage: boolean;
};

export function TeamsCards({ teams, canManage }: TeamsCardsProps) {
  return (
    <ul
      aria-label={adminCopy.teams.tableLabel}
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
    >
      {teams.map((team) => (
        <li key={team.id} className="relative">
          <Card className="aspect-square justify-center" size="sm">
            <TeamCardMenu canManage={canManage} team={team} />
            <CardHeader className="items-center pe-8 text-center">
              <CardTitle className="line-clamp-2">{team.name}</CardTitle>
              <CardDescription>
                {adminCopy.teams.columns.createdAt}:{" "}
                {formatCreatedAt(team.created_at)}
              </CardDescription>
            </CardHeader>
          </Card>
        </li>
      ))}
    </ul>
  );
}
