import "server-only";

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/core/errors";
import { withManageUow } from "@/core/db/uow";
import { hashPassword } from "@/core/security";

import { requireUserFromRequest } from "./require-user";
import { loadAuthzSnapshotForUser } from "./authz";
import {
  evaluateCanPatchUserFields,
  evaluateCanViewUserDetail,
  resolveUsersAdminScope,
  type GlobalAction,
  type UsersAdminScope,
} from "./policy";
import * as repository from "../repository";
import type { ManageClient } from "../repository";
import type { PatchUserBody, UserListItem } from "../schemas";
import { requireSuperAdmin } from "./shared";
import { throwAuthzDecision } from "./users-admin-shared";
import { hydrateAfterWrite, hydrateUserListItems } from "./users-list";

export { listUsers, type UserListPage } from "./users-list";
export { createUser } from "./users-create";

export async function getUser(
  request: Request,
  userId: string,
): Promise<UserListItem> {
  const actor = await requireUserFromRequest(request);
  const snap = await loadAuthzSnapshotForUser(actor);
  const scope = resolveUsersAdminScope(snap);

  const row = await repository.findUserById(userId);
  if (!row) {
    throw new NotFoundError("User not found");
  }

  const isTargetInScope =
    scope.type === "all"
      ? true
      : scope.type === "teams"
        ? await repository.isUserMemberOfAnyTeam(userId, [...scope.teamIds])
        : false;

  const decision = evaluateCanViewUserDetail({
    actor,
    scope,
    targetUserId: userId,
    targetInScope: isTargetInScope,
  });
  if (decision === "unauthorized") {
    throw new UnauthorizedError("Account disabled");
  }
  if (decision === "forbidden") {
    throw new NotFoundError("User not found");
  }

  const effectiveScope: UsersAdminScope =
    actor.isSuperAdmin || actor.id === userId ? { type: "all" } : scope;

  const items = await hydrateUserListItems([row], effectiveScope);
  const item = items[0];
  if (!item) {
    throw new NotFoundError("User not found");
  }
  return item;
}

function hasSensitivePatchFields(body: PatchUserBody): boolean {
  return (
    body.disabled !== undefined ||
    body.password !== undefined ||
    body.is_super_admin !== undefined
  );
}

function disabledAtFromPatch(
  disabled: boolean | undefined,
): Date | null | undefined {
  if (disabled === undefined) {
    return undefined;
  }
  return disabled ? new Date() : null;
}

function needsLastSuperAdminGuard(body: PatchUserBody): boolean {
  return body.is_super_admin === false || body.disabled === true;
}

async function assertNotLastActiveSuperAdminLockout(
  userId: string,
  body: PatchUserBody,
  client: ManageClient,
): Promise<void> {
  if (!needsLastSuperAdminGuard(body)) {
    return;
  }
  const target = await repository.findUserById(userId, client);
  if (!target) {
    throw new NotFoundError("User not found");
  }
  if (!target.is_super_admin || target.disabled_at) {
    return;
  }
  const activeSuperAdmins =
    await repository.lockAndCountActiveSuperAdmins(client);
  if (activeSuperAdmins <= 1) {
    throw new ConflictError("Cannot disable or demote the last Super Admin");
  }
}

export async function patchUser(
  request: Request,
  userId: string,
  body: PatchUserBody,
): Promise<UserListItem> {
  const actor = await requireUserFromRequest(request);
  const snap = await loadAuthzSnapshotForUser(actor);
  const scope = resolveUsersAdminScope(snap);

  const isTargetInScope =
    scope.type === "all"
      ? true
      : scope.type === "teams"
        ? await repository.isUserMemberOfAnyTeam(userId, [...scope.teamIds])
        : false;

  throwAuthzDecision(
    evaluateCanPatchUserFields({
      actor,
      scope,
      targetUserId: userId,
      targetInScope: isTargetInScope,
      hasSensitiveFields: hasSensitivePatchFields(body),
    }),
  );

  const shouldRevokeSessions =
    body.password !== undefined || body.disabled === true;
  const passwordHash =
    body.password !== undefined ? await hashPassword(body.password) : undefined;

  if (needsLastSuperAdminGuard(body) || shouldRevokeSessions) {
    const row = await withManageUow(async (client) => {
      await assertNotLastActiveSuperAdminLockout(userId, body, client);
      const updated = await repository.updateUser(
        userId,
        {
          displayName: body.display_name,
          passwordHash,
          disabledAt: disabledAtFromPatch(body.disabled),
          isSuperAdmin: body.is_super_admin,
          bumpTokenVersion: shouldRevokeSessions,
        },
        client,
      );
      if (!updated) {
        throw new NotFoundError("User not found");
      }
      if (shouldRevokeSessions) {
        await repository.revokeAllRefreshSessionsForUser(userId, client);
      }
      return updated;
    });
    return hydrateAfterWrite(row, actor, scope);
  }

  const row = await repository.updateUser(userId, {
    displayName: body.display_name,
    passwordHash,
    disabledAt: disabledAtFromPatch(body.disabled),
    isSuperAdmin: body.is_super_admin,
  });
  if (!row) {
    throw new NotFoundError("User not found");
  }
  return hydrateAfterWrite(row, actor, scope);
}

export async function revokeUserSessions(
  request: Request,
  userId: string,
): Promise<void> {
  const actor = await requireUserFromRequest(request);
  if (!actor.isSuperAdmin && actor.id !== userId) {
    throw new ForbiddenError();
  }
  await withManageUow(async (client) => {
    const row = await repository.updateUser(
      userId,
      { bumpTokenVersion: true },
      client,
    );
    if (!row) {
      throw new NotFoundError("User not found");
    }
    await repository.revokeAllRefreshSessionsForUser(userId, client);
  });
}

export async function putGlobalPermission(
  request: Request,
  userId: string,
  action: GlobalAction,
): Promise<void> {
  const actor = await requireSuperAdmin(request);
  const target = await repository.findUserById(userId);
  if (!target) {
    throw new NotFoundError("User not found");
  }
  await repository.upsertGlobalPermission({
    userId,
    action,
    grantedBy: actor.id,
  });
}

export async function deleteGlobalPermission(
  request: Request,
  userId: string,
  action: GlobalAction,
): Promise<void> {
  await requireSuperAdmin(request);
  const isDeleted = await repository.deleteGlobalPermission({ userId, action });
  if (!isDeleted) {
    throw new NotFoundError("Permission not found");
  }
}
