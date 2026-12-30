import "server-only";

import { ForbiddenError, NotFoundError } from "@/core/errors";

import { requireUserFromRequest } from "./require-user";
import { loadAuthzSnapshotForUser } from "./authz";
import {
  evaluateCanAccessUsersAdmin,
  filterMembershipsToAdminScope,
  narrowTeamIdsToAdminScope,
  resolveUsersAdminScope,
  type GlobalAction,
  type UsersAdminScope,
} from "./policy";
import * as repository from "../repository";
import type { ListUsersQuery, UserListItem, UserMembership } from "../schemas";
import {
  buildUserListItem,
  decodeUsersListCursor,
  encodeUsersListCursor,
  throwAuthzDecision,
} from "./users-admin-shared";

export type UserListPage = {
  items: UserListItem[];
  next_cursor: string | null;
};

export async function loadActorAdminScope(request: Request): Promise<{
  actor: Awaited<ReturnType<typeof requireUserFromRequest>>;
  scope: UsersAdminScope;
}> {
  const actor = await requireUserFromRequest(request);
  const snap = await loadAuthzSnapshotForUser(actor);
  throwAuthzDecision(evaluateCanAccessUsersAdmin(snap));
  return { actor, scope: resolveUsersAdminScope(snap) };
}

export async function hydrateAfterWrite(
  row: repository.UserRow,
  actor: { id: string; isSuperAdmin: boolean },
  scope: UsersAdminScope,
): Promise<UserListItem> {
  const hydrateScope: UsersAdminScope =
    actor.isSuperAdmin || actor.id === row.id ? { type: "all" } : scope;
  const items = await hydrateUserListItems([row], hydrateScope);
  const item = items[0];
  if (!item) {
    throw new NotFoundError("User not found");
  }
  return item;
}

export async function hydrateUserListItems(
  rows: repository.UserRow[],
  scope: UsersAdminScope,
): Promise<UserListItem[]> {
  const userIds = rows.map((row) => row.id);
  const [membershipRows, globalRows] = await Promise.all([
    repository.listMembershipDetailsForUsers(userIds),
    scope.type === "all"
      ? repository.listGlobalPermissionsForUsers(userIds)
      : Promise.resolve([]),
  ]);

  const membershipsByUser = new Map<string, UserMembership[]>();
  for (const row of membershipRows) {
    const list = membershipsByUser.get(row.user_id) ?? [];
    let membership = list.find((item) => item.team_id === row.team_id);
    if (!membership) {
      membership = {
        team_id: row.team_id,
        team_name: row.team_name,
        title: row.title,
        permissions: [],
      };
      list.push(membership);
      membershipsByUser.set(row.user_id, list);
    }
    if (row.action && !membership.permissions.includes(row.action)) {
      membership.permissions.push(row.action);
    }
  }

  const globalsByUser = new Map<string, GlobalAction[]>();
  for (const row of globalRows) {
    const list = globalsByUser.get(row.user_id) ?? [];
    list.push(row.action);
    globalsByUser.set(row.user_id, list);
  }

  return rows.map((row) => {
    const memberships = filterMembershipsToAdminScope(
      scope,
      membershipsByUser.get(row.id) ?? [],
    );
    return buildUserListItem({
      row,
      globalPermissions:
        scope.type === "all" ? (globalsByUser.get(row.id) ?? []) : [],
      memberships,
    });
  });
}

export async function listUsers(
  request: Request,
  query: ListUsersQuery,
): Promise<UserListPage> {
  const { scope } = await loadActorAdminScope(request);

  if (scope.type !== "all") {
    if (
      query.global_action !== undefined ||
      query.is_super_admin !== undefined
    ) {
      throw new ForbiddenError();
    }
  }

  const narrowed = narrowTeamIdsToAdminScope(scope, query.team_id ?? []);
  if (narrowed === "empty") {
    return { items: [], next_cursor: null };
  }

  const cursor =
    query.cursor !== undefined
      ? decodeUsersListCursor(query.cursor, query.sort)
      : undefined;

  const rows = await repository.listUsersAdmin({
    q: query.q,
    scopeTeamIds: narrowed === "unscoped" ? undefined : narrowed,
    particularActions: query.particular_action,
    globalActions: query.global_action,
    isSuperAdmin: query.is_super_admin,
    disabled: query.disabled,
    sort: query.sort,
    order: query.order,
    limit: query.limit + 1,
    cursor,
  });

  const pageRows = rows.slice(0, query.limit);
  const hasMore = rows.length > query.limit;
  const items = await hydrateUserListItems(pageRows, scope);
  const last = pageRows[pageRows.length - 1];
  const next_cursor =
    hasMore && last
      ? encodeUsersListCursor({
          sortValue: repository.readSortValueFromUser(query.sort, last),
          id: last.id,
        })
      : null;

  return { items, next_cursor };
}
