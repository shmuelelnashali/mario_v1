import "server-only";

import { ForbiddenError, UnauthorizedError } from "@/core/errors";

import {
  listGlobalPermissions,
  listMembershipsForUser,
  listParticularPermissionsForUser,
  listTeamCatalogsForUser,
} from "../repository";
import type {
  AuthenticatedUser,
  AuthzDecision,
  AuthzSnapshot,
  Capability,
  GlobalAction,
  ParticularAction,
} from "./policy";
import { evaluateAssertCan, evaluateCanViewCatalog } from "./policy";

function throwIfDenied(decision: AuthzDecision): void {
  if (decision === "unauthorized") {
    throw new UnauthorizedError("Account disabled");
  }
  if (decision === "forbidden") {
    throw new ForbiddenError("Missing required permission");
  }
}

export function assertCanWithSnapshot(
  snap: AuthzSnapshot,
  capability: Capability,
): void {
  throwIfDenied(evaluateAssertCan(snap, capability));
}

/** Read access to a catalog (SA or any team link) — the one shared check. */
export function assertCanViewCatalog(
  snap: AuthzSnapshot,
  catalogId: string,
): void {
  throwIfDenied(evaluateCanViewCatalog(snap, catalogId));
}

export function canWithSnapshot(
  snap: AuthzSnapshot,
  capability: Capability,
): boolean {
  return evaluateAssertCan(snap, capability) === "ok";
}

export async function loadAuthzSnapshotForUser(
  user: AuthenticatedUser,
): Promise<AuthzSnapshot> {
  const [globalActions, memberships, particularRows, catalogRows] =
    await Promise.all([
      listGlobalPermissions(user.id),
      listMembershipsForUser(user.id),
      listParticularPermissionsForUser(user.id),
      listTeamCatalogsForUser(user.id),
    ]);

  const membershipPermissions = new Map<string, Set<ParticularAction>>();
  for (const membership of memberships) {
    membershipPermissions.set(membership.team_id, new Set());
  }
  for (const row of particularRows) {
    const set = membershipPermissions.get(row.team_id) ?? new Set();
    set.add(row.action);
    membershipPermissions.set(row.team_id, set);
  }

  const teamsForCatalog = new Map<string, string[]>();
  const catalogIds = new Set<string>();
  for (const row of catalogRows) {
    catalogIds.add(row.catalog_id);
    const teams = teamsForCatalog.get(row.catalog_id) ?? [];
    teams.push(row.team_id);
    teamsForCatalog.set(row.catalog_id, teams);
  }

  return {
    user,
    global: new Set<GlobalAction>(globalActions),
    membershipPermissions,
    teamsForCatalog,
    catalogIds,
  };
}
