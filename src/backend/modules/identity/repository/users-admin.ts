import "server-only";

import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import {
  teamMemberPermissions,
  teamMembers,
  teams,
  userGlobalPermissions,
  users,
} from "@/core/db/schema/manage";

import type { GlobalAction, ParticularAction } from "../service/policy";
import { db, mapUser, type ManageClient, type UserRow } from "./shared";

export type UserListSort = "created_at" | "email" | "display_name";
export type SortOrder = "asc" | "desc";

export type ListUsersAdminFilter = {
  q?: string;
  /** When set, user must be a member of at least one of these teams. */
  scopeTeamIds?: readonly string[];
  particularActions?: readonly ParticularAction[];
  globalActions?: readonly GlobalAction[];
  isSuperAdmin?: boolean;
  disabled?: boolean;
  sort: UserListSort;
  order: SortOrder;
  limit: number;
  cursor?: { sortValue: string; id: string };
};

function sortColumn(sort: UserListSort): SQL {
  if (sort === "email") {
    return sql`${users.email}`;
  }
  if (sort === "display_name") {
    return sql`${users.displayName}`;
  }
  // The cursor carries millisecond precision (JS Date) while Postgres stores
  // microseconds, so order and compare on the truncated value to keep paging stable.
  return sql`date_trunc('milliseconds', ${users.createdAt})`;
}

function sortValueFromRow(sort: UserListSort, row: UserRow): string {
  if (sort === "email") {
    return row.email;
  }
  if (sort === "display_name") {
    return row.display_name;
  }
  return row.created_at.toISOString();
}

export function readSortValueFromUser(
  sort: UserListSort,
  row: UserRow,
): string {
  return sortValueFromRow(sort, row);
}

function sqlOr(left: SQL, right: SQL | undefined): SQL {
  const combined = or(left, right);
  if (!combined) {
    throw new Error("Expected SQL OR condition");
  }
  return combined;
}

function pushSearchCondition(conditions: SQL[], q: string | undefined): void {
  if (q === undefined || q === "") {
    return;
  }
  const pattern = `%${q}%`;
  conditions.push(
    sqlOr(ilike(users.email, pattern), ilike(users.displayName, pattern)),
  );
}

function pushDisabledCondition(
  conditions: SQL[],
  disabled: boolean | undefined,
): void {
  if (disabled === true) {
    conditions.push(isNotNull(users.disabledAt));
  } else if (disabled === false) {
    conditions.push(isNull(users.disabledAt));
  }
}

function pushScopeTeamCondition(
  conditions: SQL[],
  scopeTeamIds: readonly string[] | undefined,
  client?: ManageClient,
): "empty" | "ok" {
  if (scopeTeamIds === undefined) {
    return "ok";
  }
  if (scopeTeamIds.length === 0) {
    return "empty";
  }
  conditions.push(
    exists(
      db(client)
        .select({ one: sql`1` })
        .from(teamMembers)
        .where(
          and(
            eq(teamMembers.userId, users.id),
            inArray(teamMembers.teamId, [...scopeTeamIds]),
          ),
        ),
    ),
  );
  return "ok";
}

function pushParticularActionCondition(
  conditions: SQL[],
  filter: ListUsersAdminFilter,
  client?: ManageClient,
): "empty" | "ok" {
  if (filter.particularActions === undefined) {
    return "ok";
  }
  if (filter.particularActions.length === 0) {
    return "empty";
  }
  const permissionScope =
    filter.scopeTeamIds !== undefined && filter.scopeTeamIds.length > 0
      ? inArray(teamMemberPermissions.teamId, [...filter.scopeTeamIds])
      : undefined;
  conditions.push(
    exists(
      db(client)
        .select({ one: sql`1` })
        .from(teamMemberPermissions)
        .where(
          and(
            eq(teamMemberPermissions.userId, users.id),
            inArray(teamMemberPermissions.action, [
              ...filter.particularActions,
            ]),
            permissionScope,
          ),
        ),
    ),
  );
  return "ok";
}

function pushGlobalActionCondition(
  conditions: SQL[],
  globalActions: readonly GlobalAction[] | undefined,
  client?: ManageClient,
): "empty" | "ok" {
  if (globalActions === undefined) {
    return "ok";
  }
  if (globalActions.length === 0) {
    return "empty";
  }
  conditions.push(
    exists(
      db(client)
        .select({ one: sql`1` })
        .from(userGlobalPermissions)
        .where(
          and(
            eq(userGlobalPermissions.userId, users.id),
            inArray(userGlobalPermissions.action, [...globalActions]),
          ),
        ),
    ),
  );
  return "ok";
}

function pushCursorCondition(
  conditions: SQL[],
  filter: ListUsersAdminFilter,
): void {
  if (!filter.cursor) {
    return;
  }
  const col = sortColumn(filter.sort);
  const cursorSort =
    filter.sort === "created_at"
      ? sql`${filter.cursor.sortValue}::timestamptz`
      : filter.cursor.sortValue;
  const tieBreak =
    filter.order === "asc"
      ? and(eq(col, cursorSort), gt(users.id, filter.cursor.id))
      : and(eq(col, cursorSort), lt(users.id, filter.cursor.id));
  const primary =
    filter.order === "asc" ? gt(col, cursorSort) : lt(col, cursorSort);
  conditions.push(sqlOr(primary, tieBreak));
}

export async function listUsersAdmin(
  filter: ListUsersAdminFilter,
  client?: ManageClient,
): Promise<UserRow[]> {
  const conditions: SQL[] = [];
  pushSearchCondition(conditions, filter.q);
  if (filter.isSuperAdmin !== undefined) {
    conditions.push(eq(users.isSuperAdmin, filter.isSuperAdmin));
  }
  pushDisabledCondition(conditions, filter.disabled);
  if (
    pushScopeTeamCondition(conditions, filter.scopeTeamIds, client) === "empty"
  ) {
    return [];
  }
  if (pushParticularActionCondition(conditions, filter, client) === "empty") {
    return [];
  }
  if (
    pushGlobalActionCondition(conditions, filter.globalActions, client) ===
    "empty"
  ) {
    return [];
  }
  pushCursorCondition(conditions, filter);

  const col = sortColumn(filter.sort);
  const orderFn = filter.order === "asc" ? asc : desc;
  const rows = await db(client)
    .select()
    .from(users)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(orderFn(col), orderFn(users.id))
    .limit(filter.limit);

  return rows.map(mapUser);
}

export async function isUserMemberOfAnyTeam(
  userId: string,
  teamIds: readonly string[],
  client?: ManageClient,
): Promise<boolean> {
  if (teamIds.length === 0) {
    return false;
  }
  const rows = await db(client)
    .select({ teamId: teamMembers.teamId })
    .from(teamMembers)
    .where(
      and(
        eq(teamMembers.userId, userId),
        inArray(teamMembers.teamId, [...teamIds]),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export type UserMembershipDetailRow = {
  user_id: string;
  team_id: string;
  team_name: string;
  title: string | null;
  action: ParticularAction | null;
};

export async function listMembershipDetailsForUsers(
  userIds: readonly string[],
  client?: ManageClient,
): Promise<UserMembershipDetailRow[]> {
  if (userIds.length === 0) {
    return [];
  }
  const rows = await db(client)
    .select({
      user_id: teamMembers.userId,
      team_id: teamMembers.teamId,
      team_name: teams.name,
      title: teamMembers.title,
      action: teamMemberPermissions.action,
    })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .leftJoin(
      teamMemberPermissions,
      and(
        eq(teamMemberPermissions.teamId, teamMembers.teamId),
        eq(teamMemberPermissions.userId, teamMembers.userId),
      ),
    )
    .where(inArray(teamMembers.userId, [...userIds]));

  return rows.map((row) => ({
    user_id: row.user_id,
    team_id: row.team_id,
    team_name: row.team_name,
    title: row.title,
    action: (row.action as ParticularAction | null) ?? null,
  }));
}

export async function listGlobalPermissionsForUsers(
  userIds: readonly string[],
  client?: ManageClient,
): Promise<Array<{ user_id: string; action: GlobalAction }>> {
  if (userIds.length === 0) {
    return [];
  }
  const rows = await db(client)
    .select({
      user_id: userGlobalPermissions.userId,
      action: userGlobalPermissions.action,
    })
    .from(userGlobalPermissions)
    .where(inArray(userGlobalPermissions.userId, [...userIds]));
  return rows.map((row) => ({
    user_id: row.user_id,
    action: row.action as GlobalAction,
  }));
}
