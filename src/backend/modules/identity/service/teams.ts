import "server-only";

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "@/core/errors";
import { createSystemId } from "@/core/ids";

import { requireUserFromRequest } from "./require-user";
import { loadAuthzSnapshotForUser } from "./authz";
import {
  evaluateCanManageTeamMemberPermissions,
  evaluateCanManageTeamMembership,
  GRANTABLE_PARTICULAR_ACTIONS,
  resolveUsersAdminScope,
  type ParticularAction,
  type UsersAdminScope,
} from "./policy";
import * as repository from "../repository";
import type {
  CreateTeamBody,
  PatchTeamBody,
  TeamDto,
  TeamCatalogDto,
  TeamMemberDto,
} from "../schemas";
import { isUniqueViolation, requireSuperAdmin, toTeamDto } from "./shared";
import { throwAuthzDecision } from "./users-admin-shared";

async function loadScope(request: Request): Promise<{
  actor: Awaited<ReturnType<typeof requireUserFromRequest>>;
  scope: UsersAdminScope;
}> {
  const actor = await requireUserFromRequest(request);
  const snap = await loadAuthzSnapshotForUser(actor);
  return { actor, scope: resolveUsersAdminScope(snap) };
}

export async function listTeams(request: Request): Promise<TeamDto[]> {
  const { scope } = await loadScope(request);
  if (scope.type === "all") {
    const rows = await repository.listTeams();
    return rows.map(toTeamDto);
  }
  if (scope.type === "none") {
    return [];
  }
  const rows = await repository.listTeamsByIds([...scope.teamIds]);
  return rows.map(toTeamDto);
}

export async function createTeam(
  request: Request,
  body: CreateTeamBody,
): Promise<TeamDto> {
  await requireSuperAdmin(request);
  try {
    const row = await repository.insertTeam({
      id: createSystemId("TEM"),
      name: body.name.trim(),
    });
    return toTeamDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Team name already exists");
    }
    throw error;
  }
}

export async function getTeam(
  request: Request,
  teamId: string,
): Promise<TeamDto> {
  const { scope } = await loadScope(request);
  if (scope.type === "none") {
    throw new NotFoundError("Team not found");
  }
  if (scope.type === "teams" && !scope.teamIds.has(teamId)) {
    throw new NotFoundError("Team not found");
  }
  const row = await repository.findTeamById(teamId);
  if (!row) {
    throw new NotFoundError("Team not found");
  }
  return toTeamDto(row);
}

export async function patchTeam(
  request: Request,
  teamId: string,
  body: PatchTeamBody,
): Promise<TeamDto> {
  await requireSuperAdmin(request);
  try {
    const row = await repository.updateTeamName(teamId, body.name.trim());
    if (!row) {
      throw new NotFoundError("Team not found");
    }
    return toTeamDto(row);
  } catch (error) {
    if (error instanceof NotFoundError) {
      throw error;
    }
    if (isUniqueViolation(error)) {
      throw new ConflictError("Team name already exists");
    }
    throw error;
  }
}

export async function deleteTeam(
  request: Request,
  teamId: string,
): Promise<void> {
  await requireSuperAdmin(request);
  const isDeleted = await repository.deleteTeam(teamId);
  if (!isDeleted) {
    throw new NotFoundError("Team not found");
  }
}

function aggregateTeamMembers(
  rows: Awaited<ReturnType<typeof repository.listMembersForTeam>>,
): TeamMemberDto[] {
  const byUser = new Map<string, TeamMemberDto>();
  for (const row of rows) {
    let member = byUser.get(row.user_id);
    if (!member) {
      member = {
        user_id: row.user_id,
        email: row.email,
        display_name: row.display_name,
        title: row.title,
        permissions: [],
      };
      byUser.set(row.user_id, member);
    }
    if (row.action && !member.permissions.includes(row.action)) {
      member.permissions.push(row.action);
    }
  }
  return [...byUser.values()];
}

export async function listTeamMembers(
  request: Request,
  teamId: string,
): Promise<TeamMemberDto[]> {
  const { scope } = await loadScope(request);
  if (scope.type === "none") {
    throw new NotFoundError("Team not found");
  }
  if (scope.type === "teams" && !scope.teamIds.has(teamId)) {
    throw new NotFoundError("Team not found");
  }
  const team = await repository.findTeamById(teamId);
  if (!team) {
    throw new NotFoundError("Team not found");
  }
  return aggregateTeamMembers(await repository.listMembersForTeam(teamId));
}

export async function listTeamCatalogs(
  request: Request,
  teamId: string,
): Promise<TeamCatalogDto[]> {
  const actor = await requireUserFromRequest(request);
  const snap = await loadAuthzSnapshotForUser(actor);
  const scope = resolveUsersAdminScope(snap);
  const isMember = await repository.isTeamMember(teamId, actor.id);
  const canRead =
    actor.isSuperAdmin ||
    isMember ||
    (scope.type === "teams" && scope.teamIds.has(teamId));
  if (!canRead) {
    throw new NotFoundError("Team not found");
  }
  const team = await repository.findTeamById(teamId);
  if (!team) {
    throw new NotFoundError("Team not found");
  }
  return repository.listCatalogsForTeam(teamId);
}

export async function putTeamMember(
  request: Request,
  input: {
    teamId: string;
    userId: string;
    title: string | null | undefined;
  },
): Promise<void> {
  const { actor, scope } = await loadScope(request);
  throwAuthzDecision(
    evaluateCanManageTeamMembership({
      actor,
      teamId: input.teamId,
      scope,
    }),
  );
  const team = await repository.findTeamById(input.teamId);
  if (!team) {
    throw new NotFoundError("Team not found");
  }
  const user = await repository.findUserById(input.userId);
  if (!user) {
    throw new NotFoundError("User not found");
  }
  await repository.upsertTeamMember({
    teamId: input.teamId,
    userId: input.userId,
    title: input.title,
  });
}

export async function deleteTeamMember(
  request: Request,
  teamId: string,
  userId: string,
): Promise<void> {
  const { actor, scope } = await loadScope(request);
  throwAuthzDecision(evaluateCanManageTeamMembership({ actor, teamId, scope }));
  const isDeleted = await repository.deleteTeamMember(teamId, userId);
  if (!isDeleted) {
    throw new NotFoundError("Membership not found");
  }
}

export async function putTeamCatalog(
  request: Request,
  teamId: string,
  catalogId: string,
): Promise<void> {
  await requireSuperAdmin(request);
  const team = await repository.findTeamById(teamId);
  if (!team) {
    throw new NotFoundError("Team not found");
  }
  try {
    await repository.upsertTeamCatalog({ teamId, catalogId });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return;
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "23503"
    ) {
      throw new NotFoundError("Catalog not found");
    }
    throw error;
  }
}

export async function deleteTeamCatalog(
  request: Request,
  teamId: string,
  catalogId: string,
): Promise<void> {
  await requireSuperAdmin(request);
  const isDeleted = await repository.deleteTeamCatalog(teamId, catalogId);
  if (!isDeleted) {
    throw new NotFoundError("Team catalog link not found");
  }
}

async function assertCanManageTeamMemberPermissions(
  request: Request,
  input: { teamId: string; targetUserId: string },
): Promise<{ actorId: string }> {
  const actor = await requireUserFromRequest(request);
  const [isActorMember, isTargetMember, hasManagePermissions] =
    await Promise.all([
      repository.isTeamMember(input.teamId, actor.id),
      repository.isTeamMember(input.teamId, input.targetUserId),
      repository.membershipHasAction({
        teamId: input.teamId,
        userId: actor.id,
        action: "manage_permissions",
      }),
    ]);

  const decision = evaluateCanManageTeamMemberPermissions({
    actor,
    isActorMember,
    hasManagePermissions,
    isTargetMember,
  });
  if (decision === "unauthorized") {
    throw new UnauthorizedError("Account disabled");
  }
  if (decision === "forbidden") {
    throw new ForbiddenError("Cannot manage permissions for this membership");
  }
  return { actorId: actor.id };
}

export async function putTeamMemberPermission(
  request: Request,
  input: {
    teamId: string;
    targetUserId: string;
    action: ParticularAction;
  },
): Promise<void> {
  if (!GRANTABLE_PARTICULAR_ACTIONS.has(input.action)) {
    throw new ValidationError("Action is not grantable");
  }
  const { actorId } = await assertCanManageTeamMemberPermissions(request, {
    teamId: input.teamId,
    targetUserId: input.targetUserId,
  });
  await repository.upsertTeamMemberPermission({
    teamId: input.teamId,
    userId: input.targetUserId,
    action: input.action,
    grantedBy: actorId,
  });
}

export async function deleteTeamMemberPermission(
  request: Request,
  input: {
    teamId: string;
    targetUserId: string;
    action: ParticularAction;
  },
): Promise<void> {
  if (!GRANTABLE_PARTICULAR_ACTIONS.has(input.action)) {
    throw new ValidationError("Action is not grantable");
  }
  await assertCanManageTeamMemberPermissions(request, {
    teamId: input.teamId,
    targetUserId: input.targetUserId,
  });
  const isDeleted = await repository.deleteTeamMemberPermission({
    teamId: input.teamId,
    userId: input.targetUserId,
    action: input.action,
  });
  if (!isDeleted) {
    throw new NotFoundError("Permission not found");
  }
}
