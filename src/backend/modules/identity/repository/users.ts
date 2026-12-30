import "server-only";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { userGlobalPermissions, users } from "@/core/db/schema/manage";

import type { GlobalAction } from "../service/policy";
import { db, mapUser, type ManageClient, type UserRow } from "./shared";

export async function findUserByEmail(
  email: string,
  client?: ManageClient,
): Promise<UserRow | null> {
  const rows = await db(client)
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  const row = rows[0];
  return row ? mapUser(row) : null;
}

export async function findUserById(
  userId: string,
  client?: ManageClient,
): Promise<UserRow | null> {
  const rows = await db(client)
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const row = rows[0];
  return row ? mapUser(row) : null;
}

export async function listDisplayNames(
  userIds: readonly string[],
): Promise<{ id: string; displayName: string }[]> {
  if (userIds.length === 0) return [];
  return db()
    .select({ id: users.id, displayName: users.displayName })
    .from(users)
    .where(inArray(users.id, [...userIds]));
}

export async function insertUser(
  input: {
    id: string;
    email: string;
    passwordHash: string;
    displayName: string;
    isSuperAdmin: boolean;
  },
  client?: ManageClient,
): Promise<UserRow> {
  const rows = await db(client)
    .insert(users)
    .values({
      id: input.id,
      email: input.email,
      passwordHash: input.passwordHash,
      displayName: input.displayName,
      isSuperAdmin: input.isSuperAdmin,
    })
    .returning();
  const row = rows[0];
  if (!row) {
    throw new Error("insertUser returned no row");
  }
  return mapUser(row);
}

export async function updateUser(
  userId: string,
  patch: {
    displayName?: string;
    passwordHash?: string;
    disabledAt?: Date | null;
    isSuperAdmin?: boolean;
    bumpTokenVersion?: boolean;
  },
  client?: ManageClient,
): Promise<UserRow | null> {
  const rows = await db(client)
    .update(users)
    .set({
      displayName:
        patch.displayName !== undefined
          ? patch.displayName
          : sql`${users.displayName}`,
      passwordHash:
        patch.passwordHash !== undefined
          ? patch.passwordHash
          : sql`${users.passwordHash}`,
      disabledAt:
        patch.disabledAt !== undefined
          ? patch.disabledAt
          : sql`${users.disabledAt}`,
      isSuperAdmin:
        patch.isSuperAdmin !== undefined
          ? patch.isSuperAdmin
          : sql`${users.isSuperAdmin}`,
      tokenVersion: patch.bumpTokenVersion
        ? sql`${users.tokenVersion} + 1`
        : sql`${users.tokenVersion}`,
      updatedAt: sql`now()`,
    })
    .where(eq(users.id, userId))
    .returning();
  const row = rows[0];
  return row ? mapUser(row) : null;
}

/** Lock active Super Admin rows; call only inside a manage transaction. */
export async function lockAndCountActiveSuperAdmins(
  client: ManageClient,
): Promise<number> {
  const rows = await db(client)
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.isSuperAdmin, true), isNull(users.disabledAt)))
    .for("update");
  return rows.length;
}

export async function listGlobalPermissions(
  userId: string,
  client?: ManageClient,
): Promise<GlobalAction[]> {
  const rows = await db(client)
    .select({ action: userGlobalPermissions.action })
    .from(userGlobalPermissions)
    .where(eq(userGlobalPermissions.userId, userId));
  return rows.map((row) => row.action as GlobalAction);
}

export async function upsertGlobalPermission(
  input: { userId: string; action: GlobalAction; grantedBy: string },
  client?: ManageClient,
): Promise<void> {
  await db(client)
    .insert(userGlobalPermissions)
    .values({
      userId: input.userId,
      action: input.action,
      grantedBy: input.grantedBy,
    })
    .onConflictDoNothing();
}

export async function deleteGlobalPermission(
  input: { userId: string; action: GlobalAction },
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(userGlobalPermissions)
    .where(
      and(
        eq(userGlobalPermissions.userId, input.userId),
        eq(userGlobalPermissions.action, input.action),
      ),
    )
    .returning({ userId: userGlobalPermissions.userId });
  return rows.length > 0;
}
