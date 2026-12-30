import "server-only";

import { and, asc, eq, inArray, sql } from "drizzle-orm";

import {
  catalogs,
  teamCatalogs,
  teamMemberPermissions,
  teamMembers,
  teams,
  users,
} from "@/core/db/schema/manage";

import type { ParticularAction } from "../service/policy";
import {
  db,
  mapMembership,
  mapTeam,
  type ManageClient,
  type MembershipRow,
  type TeamRow,
} from "./shared";

export async function listMembershipsForUser(
  userId: string,
  client?: ManageClient,
): Promise<MembershipRow[]> {
  const rows = await db(client)
    .select()
    .from(teamMembers)
    .where(eq(teamMembers.userId, userId));
  return rows.map(mapMembership);
}

export async function listParticularPermissionsForUser(
  userId: string,
  client?: ManageClient,
): Promise<Array<{ team_id: string; action: ParticularAction }>> {
  const rows = await db(client)
    .select({
      team_id: teamMemberPermissions.teamId,
      action: teamMemberPermissions.action,
    })
    .from(teamMemberPermissions)
    .where(eq(teamMemberPermissions.userId, userId));
  return rows.map((row) => ({
    team_id: row.team_id,
    action: row.action as ParticularAction,
  }));
}

export async function listTeamCatalogsForUser(
  userId: string,
  client?: ManageClient,
): Promise<Array<{ team_id: string; catalog_id: string }>> {
  const rows = await db(client)
    .select({
      team_id: teamCatalogs.teamId,
      catalog_id: teamCatalogs.catalogId,
    })
    .from(teamCatalogs)
    .innerJoin(
      teamMembers,
      and(
        eq(teamMembers.teamId, teamCatalogs.teamId),
        eq(teamMembers.userId, userId),
      ),
    );
  return rows;
}

export async function isTeamMember(
  teamId: string,
  userId: string,
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .select({ teamId: teamMembers.teamId })
    .from(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)))
    .limit(1);
  return rows.length > 0;
}

export async function membershipHasAction(
  input: {
    teamId: string;
    userId: string;
    action: ParticularAction;
  },
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .select({ action: teamMemberPermissions.action })
    .from(teamMemberPermissions)
    .where(
      and(
        eq(teamMemberPermissions.teamId, input.teamId),
        eq(teamMemberPermissions.userId, input.userId),
        eq(teamMemberPermissions.action, input.action),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function upsertTeamMemberPermission(
  input: {
    teamId: string;
    userId: string;
    action: ParticularAction;
    grantedBy: string;
  },
  client?: ManageClient,
): Promise<void> {
  await db(client)
    .insert(teamMemberPermissions)
    .values({
      teamId: input.teamId,
      userId: input.userId,
      action: input.action,
      grantedBy: input.grantedBy,
    })
    .onConflictDoNothing();
}

export async function deleteTeamMemberPermission(
  input: { teamId: string; userId: string; action: ParticularAction },
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(teamMemberPermissions)
    .where(
      and(
        eq(teamMemberPermissions.teamId, input.teamId),
        eq(teamMemberPermissions.userId, input.userId),
        eq(teamMemberPermissions.action, input.action),
      ),
    )
    .returning({ teamId: teamMemberPermissions.teamId });
  return rows.length > 0;
}

export async function insertTeam(
  input: { id: string; name: string },
  client?: ManageClient,
): Promise<TeamRow> {
  const rows = await db(client)
    .insert(teams)
    .values({ id: input.id, name: input.name })
    .returning();
  const row = rows[0];
  if (!row) {
    throw new Error("insertTeam returned no row");
  }
  return mapTeam(row);
}

export async function findTeamById(
  teamId: string,
  client?: ManageClient,
): Promise<TeamRow | null> {
  const rows = await db(client)
    .select()
    .from(teams)
    .where(eq(teams.id, teamId))
    .limit(1);
  const row = rows[0];
  return row ? mapTeam(row) : null;
}

export async function listTeams(client?: ManageClient): Promise<TeamRow[]> {
  const rows = await db(client).select().from(teams).orderBy(asc(teams.name));
  return rows.map(mapTeam);
}

export async function listTeamsByIds(
  teamIds: readonly string[],
  client?: ManageClient,
): Promise<TeamRow[]> {
  if (teamIds.length === 0) {
    return [];
  }
  const rows = await db(client)
    .select()
    .from(teams)
    .where(inArray(teams.id, [...teamIds]))
    .orderBy(asc(teams.name));
  return rows.map(mapTeam);
}

export type TeamMemberDetailRow = {
  user_id: string;
  email: string;
  display_name: string;
  title: string | null;
  action: ParticularAction | null;
};

export async function listMembersForTeam(
  teamId: string,
  client?: ManageClient,
): Promise<TeamMemberDetailRow[]> {
  const rows = await db(client)
    .select({
      user_id: teamMembers.userId,
      email: users.email,
      display_name: users.displayName,
      title: teamMembers.title,
      action: teamMemberPermissions.action,
    })
    .from(teamMembers)
    .innerJoin(users, eq(users.id, teamMembers.userId))
    .leftJoin(
      teamMemberPermissions,
      and(
        eq(teamMemberPermissions.teamId, teamMembers.teamId),
        eq(teamMemberPermissions.userId, teamMembers.userId),
      ),
    )
    .where(eq(teamMembers.teamId, teamId))
    .orderBy(asc(users.displayName), asc(users.email));

  return rows.map((row) => ({
    user_id: row.user_id,
    email: row.email,
    display_name: row.display_name,
    title: row.title,
    action: (row.action as ParticularAction | null) ?? null,
  }));
}

export type TeamCatalogDetailRow = {
  catalog_id: string;
  name: string;
};

export async function listCatalogsForTeam(
  teamId: string,
  client?: ManageClient,
): Promise<TeamCatalogDetailRow[]> {
  const rows = await db(client)
    .select({
      catalog_id: teamCatalogs.catalogId,
      name: catalogs.displayName,
    })
    .from(teamCatalogs)
    .innerJoin(catalogs, eq(catalogs.id, teamCatalogs.catalogId))
    .where(eq(teamCatalogs.teamId, teamId))
    .orderBy(asc(catalogs.displayName));

  return rows.map((row) => ({
    catalog_id: row.catalog_id,
    name: row.name,
  }));
}

export async function updateTeamName(
  teamId: string,
  name: string,
  client?: ManageClient,
): Promise<TeamRow | null> {
  const rows = await db(client)
    .update(teams)
    .set({ name, updatedAt: sql`now()` })
    .where(eq(teams.id, teamId))
    .returning();
  const row = rows[0];
  return row ? mapTeam(row) : null;
}

export async function deleteTeam(
  teamId: string,
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(teams)
    .where(eq(teams.id, teamId))
    .returning({ id: teams.id });
  return rows.length > 0;
}

export async function upsertTeamMember(
  input: { teamId: string; userId: string; title?: string | null },
  client?: ManageClient,
): Promise<void> {
  const isTitleProvided = input.title !== undefined;
  await db(client)
    .insert(teamMembers)
    .values({
      teamId: input.teamId,
      userId: input.userId,
      title: input.title ?? null,
    })
    .onConflictDoUpdate({
      target: [teamMembers.teamId, teamMembers.userId],
      set: {
        title: isTitleProvided
          ? (input.title ?? null)
          : sql`${teamMembers.title}`,
      },
    });
}

export async function deleteTeamMember(
  teamId: string,
  userId: string,
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)))
    .returning({ teamId: teamMembers.teamId });
  return rows.length > 0;
}

export async function upsertTeamCatalog(
  input: { teamId: string; catalogId: string },
  client?: ManageClient,
): Promise<void> {
  await db(client)
    .insert(teamCatalogs)
    .values({
      teamId: input.teamId,
      catalogId: input.catalogId,
    })
    .onConflictDoNothing();
}

export async function deleteTeamCatalog(
  teamId: string,
  catalogId: string,
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(teamCatalogs)
    .where(
      and(
        eq(teamCatalogs.teamId, teamId),
        eq(teamCatalogs.catalogId, catalogId),
      ),
    )
    .returning({ teamId: teamCatalogs.teamId });
  return rows.length > 0;
}
