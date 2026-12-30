import "server-only";

import { cache } from "react";

import { listDisplayNames } from "./repository";
import {
  assertCanViewCatalog,
  assertCanWithSnapshot,
  canWithSnapshot,
  loadAuthzSnapshotForUser,
} from "./service/authz";
import type {
  AuthenticatedUser,
  AuthzSnapshot,
  Capability,
} from "./service/policy";
import { requireUser, requireUserFromRequest } from "./service/require-user";

export type {
  AuthenticatedUser,
  AuthzSnapshot,
  Capability,
  GlobalAction,
  ParticularAction,
} from "./service/policy";

export { assertCanViewCatalog, assertCanWithSnapshot, canWithSnapshot };
/** Pages catch this from the DAL; they may not import core directly. */
export { UnauthorizedError } from "@/core/errors";
export { requireUserFromRequest };

/** RSC-safe: memoized within a single render pass. */
export const getCurrentUser = cache(async () => requireUser());

/** RSC-safe authz snapshot (memoized within a render pass). */
export const getAuthzSnapshot = cache(async (): Promise<AuthzSnapshot> => {
  const user = await getCurrentUser();
  return loadAuthzSnapshotForUser(user);
});

/** Authz for Route Handlers / other modules using an explicit Request. */
export async function assertCanForRequest(
  request: Request,
  capability: Capability,
): Promise<AuthenticatedUser> {
  const user = await requireUserFromRequest(request);
  const snap = await loadAuthzSnapshotForUser(user);
  assertCanWithSnapshot(snap, capability);
  return user;
}

/** DAL entry for other modules / RSC / Actions — loads a cached snapshot. */
export async function assertCan(capability: Capability): Promise<void> {
  const snap = await getAuthzSnapshot();
  assertCanWithSnapshot(snap, capability);
}

export async function can(capability: Capability): Promise<boolean> {
  const snap = await getAuthzSnapshot();
  return canWithSnapshot(snap, capability);
}

export async function getAccessibleCatalogIds(): Promise<ReadonlySet<string>> {
  const snap = await getAuthzSnapshot();
  return snap.catalogIds;
}

/** Route-handler safe: build snapshot for an already-authenticated user. */
export async function getAuthzSnapshotForUser(
  user: AuthenticatedUser,
): Promise<AuthzSnapshot> {
  return loadAuthzSnapshotForUser(user);
}

/** Route-handler entry: authenticated user + their authz snapshot. */
export async function requireActor(
  request: Request,
): Promise<{ user: AuthenticatedUser; snap: AuthzSnapshot }> {
  const user = await requireUserFromRequest(request);
  const snap = await getAuthzSnapshotForUser(user);
  return { user, snap };
}

/** Other modules: display names by user id (a deleted user has none). */
export async function listUserDisplayNames(
  userIds: readonly string[],
): Promise<Map<string, string>> {
  const rows = await listDisplayNames([...new Set(userIds)]);
  return new Map(rows.map((row) => [row.id, row.displayName]));
}
