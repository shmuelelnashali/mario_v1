import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";

import { refreshSessions } from "@/core/db/schema/manage";

import {
  db,
  mapSession,
  type ManageClient,
  type RefreshSessionRow,
} from "./shared";

export async function insertRefreshSession(
  input: {
    id: string;
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  },
  client?: ManageClient,
): Promise<void> {
  await db(client).insert(refreshSessions).values({
    id: input.id,
    userId: input.userId,
    tokenHash: input.tokenHash,
    familyId: input.familyId,
    expiresAt: input.expiresAt,
  });
}

export async function findRefreshSessionByHash(
  tokenHash: string,
  client?: ManageClient,
): Promise<RefreshSessionRow | null> {
  const rows = await db(client)
    .select()
    .from(refreshSessions)
    .where(eq(refreshSessions.tokenHash, tokenHash))
    .for("update")
    .limit(1);
  const row = rows[0];
  return row ? mapSession(row) : null;
}

export async function findRefreshSessionById(
  sessionId: string,
  client?: ManageClient,
): Promise<RefreshSessionRow | null> {
  const rows = await db(client)
    .select()
    .from(refreshSessions)
    .where(eq(refreshSessions.id, sessionId))
    .for("update")
    .limit(1);
  const row = rows[0];
  return row ? mapSession(row) : null;
}

export async function revokeRefreshSession(
  sessionId: string,
  client?: ManageClient,
): Promise<void> {
  await db(client)
    .update(refreshSessions)
    .set({
      revokedAt: sql`coalesce(${refreshSessions.revokedAt}, now())`,
    })
    .where(eq(refreshSessions.id, sessionId));
}

export async function markRefreshReplaced(
  input: {
    sessionId: string;
    replacedBySessionId: string;
  },
  client?: ManageClient,
): Promise<void> {
  await db(client)
    .update(refreshSessions)
    .set({
      revokedAt: sql`coalesce(${refreshSessions.revokedAt}, now())`,
      replacedBySessionId: input.replacedBySessionId,
      lastUsedAt: sql`now()`,
    })
    .where(eq(refreshSessions.id, input.sessionId));
}

export async function revokeRefreshFamily(
  familyId: string,
  client?: ManageClient,
): Promise<void> {
  await db(client)
    .update(refreshSessions)
    .set({
      revokedAt: sql`coalesce(${refreshSessions.revokedAt}, now())`,
    })
    .where(
      and(
        eq(refreshSessions.familyId, familyId),
        isNull(refreshSessions.revokedAt),
      ),
    );
}

export async function revokeAllRefreshSessionsForUser(
  userId: string,
  client?: ManageClient,
): Promise<void> {
  await db(client)
    .update(refreshSessions)
    .set({
      revokedAt: sql`coalesce(${refreshSessions.revokedAt}, now())`,
    })
    .where(
      and(
        eq(refreshSessions.userId, userId),
        isNull(refreshSessions.revokedAt),
      ),
    );
}
