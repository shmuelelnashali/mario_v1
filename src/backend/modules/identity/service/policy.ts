import "server-only";

export {
  GRANTABLE_PARTICULAR_ACTIONS,
  type GlobalAction,
  type ParticularAction,
} from "../schemas";

import {
  GLOBAL_ACTIONS,
  PARTICULAR_ACTIONS,
  type GlobalAction,
  type ParticularAction,
} from "../schemas";

export type Capability =
  | { type: "global"; action: GlobalAction }
  | { type: "particular"; action: ParticularAction; catalogId: string };

export type AuthenticatedUser = {
  id: string;
  email: string;
  displayName: string;
  isSuperAdmin: boolean;
  tokenVersion: number;
  disabledAt: string | null;
};

export type AuthzSnapshot = {
  user: AuthenticatedUser;
  global: ReadonlySet<GlobalAction>;
  /** teamId → particular actions on that membership */
  membershipPermissions: ReadonlyMap<string, ReadonlySet<ParticularAction>>;
  /** catalogId → teamIds linking the user to the catalog */
  teamsForCatalog: ReadonlyMap<string, readonly string[]>;
  /** Union of accessible catalog ids (for list filters) */
  catalogIds: ReadonlySet<string>;
};

export type AuthzDecision = "ok" | "unauthorized" | "forbidden";

export function isGlobalAction(value: string): value is GlobalAction {
  return (GLOBAL_ACTIONS as readonly string[]).includes(value);
}

export function isParticularAction(value: string): value is ParticularAction {
  return (PARTICULAR_ACTIONS as readonly string[]).includes(value);
}

export function isUserDisabled(user: AuthenticatedUser): boolean {
  return user.disabledAt !== null;
}

export function evaluateAssertCan(
  snap: AuthzSnapshot,
  capability: Capability,
): AuthzDecision {
  if (isUserDisabled(snap.user)) {
    return "unauthorized";
  }
  if (snap.user.isSuperAdmin) {
    return "ok";
  }

  if (capability.type === "global") {
    return snap.global.has(capability.action) ? "ok" : "forbidden";
  }

  const teams = snap.teamsForCatalog.get(capability.catalogId) ?? [];
  const hasAction = teams.some((teamId) =>
    snap.membershipPermissions.get(teamId)?.has(capability.action),
  );
  return hasAction ? "ok" : "forbidden";
}

/** Read access to a catalog: Super Admin, or a member of any team linked to it. */
export function evaluateCanViewCatalog(
  snap: AuthzSnapshot,
  catalogId: string,
): AuthzDecision {
  if (isUserDisabled(snap.user)) {
    return "unauthorized";
  }
  if (snap.user.isSuperAdmin || snap.catalogIds.has(catalogId)) {
    return "ok";
  }
  return "forbidden";
}

export function evaluateCanManageTeamMemberPermissions(input: {
  actor: AuthenticatedUser;
  isActorMember: boolean;
  hasManagePermissions: boolean;
  isTargetMember: boolean;
}): AuthzDecision {
  if (isUserDisabled(input.actor)) {
    return "unauthorized";
  }
  if (!input.isTargetMember) {
    return "forbidden";
  }
  if (input.actor.isSuperAdmin) {
    return "ok";
  }
  if (!input.isActorMember || !input.hasManagePermissions) {
    return "forbidden";
  }
  return "ok";
}

/** Admin directory scope: all users (SA) or teams where actor has manage_permissions. */
export type UsersAdminScope =
  | { type: "all" }
  | { type: "teams"; teamIds: ReadonlySet<string> }
  | { type: "none" };

export function resolveUsersAdminScope(snap: AuthzSnapshot): UsersAdminScope {
  if (snap.user.isSuperAdmin) {
    return { type: "all" };
  }
  const teamIds = new Set<string>();
  for (const [teamId, actions] of snap.membershipPermissions) {
    if (actions.has("manage_permissions")) {
      teamIds.add(teamId);
    }
  }
  if (teamIds.size === 0) {
    return { type: "none" };
  }
  return { type: "teams", teamIds };
}

export function evaluateCanAccessUsersAdmin(
  snap: AuthzSnapshot,
): AuthzDecision {
  if (isUserDisabled(snap.user)) {
    return "unauthorized";
  }
  return resolveUsersAdminScope(snap).type === "none" ? "forbidden" : "ok";
}

/**
 * Intersect requested team filter with admin scope.
 * Out-of-scope ids are dropped (AND with scope), not rejected.
 */
export function narrowTeamIdsToAdminScope(
  scope: UsersAdminScope,
  requestedTeamIds: readonly string[],
): readonly string[] | "unscoped" | "empty" {
  if (scope.type === "none") {
    return "empty";
  }
  if (requestedTeamIds.length === 0) {
    return scope.type === "all" ? "unscoped" : [...scope.teamIds];
  }
  if (scope.type === "all") {
    return requestedTeamIds;
  }
  const narrowed = requestedTeamIds.filter((id) => scope.teamIds.has(id));
  return narrowed.length === 0 ? "empty" : narrowed;
}

export type CreateUserAuthzResult =
  | { decision: "unauthorized" | "forbidden" }
  | { decision: "invalid"; reason: "team_id_required" }
  | {
      decision: "ok";
      mode: "super_admin" | "team_manager";
      teamId: string | null;
    };

export function evaluateCreateUserAuthorization(input: {
  actor: AuthenticatedUser;
  scope: UsersAdminScope;
  teamId: string | undefined;
  isSuperAdminRequested: boolean;
}): CreateUserAuthzResult {
  if (isUserDisabled(input.actor)) {
    return { decision: "unauthorized" };
  }
  if (input.scope.type === "none") {
    return { decision: "forbidden" };
  }
  if (input.scope.type === "all") {
    return {
      decision: "ok",
      mode: "super_admin",
      teamId: input.teamId ?? null,
    };
  }
  if (input.isSuperAdminRequested) {
    return { decision: "forbidden" };
  }
  if (input.teamId === undefined || input.teamId === "") {
    return { decision: "invalid", reason: "team_id_required" };
  }
  if (!input.scope.teamIds.has(input.teamId)) {
    return { decision: "forbidden" };
  }
  return {
    decision: "ok",
    mode: "team_manager",
    teamId: input.teamId,
  };
}

export function evaluateCanPatchUserFields(input: {
  actor: AuthenticatedUser;
  scope: UsersAdminScope;
  targetUserId: string;
  targetInScope: boolean;
  hasSensitiveFields: boolean;
}): AuthzDecision {
  if (isUserDisabled(input.actor)) {
    return "unauthorized";
  }
  const isSelf = input.actor.id === input.targetUserId;
  if (input.hasSensitiveFields) {
    return input.actor.isSuperAdmin ? "ok" : "forbidden";
  }
  if (input.actor.isSuperAdmin || isSelf) {
    return "ok";
  }
  if (input.scope.type === "teams" && input.targetInScope) {
    return "ok";
  }
  return "forbidden";
}

/** Add/remove membership in team T (not particular grants). */
export function evaluateCanManageTeamMembership(input: {
  actor: AuthenticatedUser;
  teamId: string;
  scope: UsersAdminScope;
}): AuthzDecision {
  if (isUserDisabled(input.actor)) {
    return "unauthorized";
  }
  if (input.actor.isSuperAdmin) {
    return "ok";
  }
  if (input.scope.type === "teams" && input.scope.teamIds.has(input.teamId)) {
    return "ok";
  }
  return "forbidden";
}

export function filterMembershipsToAdminScope<T extends { team_id: string }>(
  scope: UsersAdminScope,
  memberships: readonly T[],
): T[] {
  if (scope.type === "all") {
    return [...memberships];
  }
  if (scope.type === "none") {
    return [];
  }
  return memberships.filter((m) => scope.teamIds.has(m.team_id));
}

export function evaluateCanViewUserDetail(input: {
  actor: AuthenticatedUser;
  scope: UsersAdminScope;
  targetUserId: string;
  targetInScope: boolean;
}): AuthzDecision {
  if (isUserDisabled(input.actor)) {
    return "unauthorized";
  }
  if (input.actor.isSuperAdmin || input.actor.id === input.targetUserId) {
    return "ok";
  }
  if (input.scope.type === "teams" && input.targetInScope) {
    return "ok";
  }
  return "forbidden";
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Decision when a refresh session row is already revoked.
 * True reuse (successor also rotated/revoked) → wipe family.
 * Concurrent loser (successor still live) → expire this attempt only.
 */
export function evaluateRevokedRefreshReuse(input: {
  hasSuccessorId: boolean;
  successor: {
    revokedAt: Date | null;
    replacedBySessionId: string | null;
  } | null;
}): "reuse_detected" | "session_expired" {
  if (!input.hasSuccessorId) {
    return "session_expired";
  }
  if (
    input.successor &&
    (input.successor.revokedAt !== null ||
      input.successor.replacedBySessionId !== null)
  ) {
    return "reuse_detected";
  }
  return "session_expired";
}
