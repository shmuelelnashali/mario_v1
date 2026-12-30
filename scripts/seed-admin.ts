/**
 * Idempotent Super Admin seed via Drizzle.
 * Creates SA only when SEED_ADMIN_EMAIL does not already exist.
 * Does not reset password, re-enable, or force SA on an existing user.
 *
 * Usage: pnpm seed-admin
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { eq } from "drizzle-orm";

import { createManageScriptClient } from "../src/backend/core/db/create-manage-client";
import { createSystemId } from "../src/backend/core/create-system-id";
import { users } from "../src/backend/core/db/schema/manage/users";
import { hashWithArgon2 } from "../src/backend/core/security/argon2-params";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function stripQuotes(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function applyEnvLine(line: string): void {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) {
    return;
  }
  const eqIndex = trimmed.indexOf("=");
  if (eqIndex <= 0) {
    return;
  }
  const key = trimmed.slice(0, eqIndex).trim();
  const value = stripQuotes(trimmed.slice(eqIndex + 1).trim());
  if (process.env[key] === undefined) {
    process.env[key] = value;
  }
}

function loadEnvFile(filePath: string): void {
  try {
    for (const line of readFileSync(filePath, "utf8").split("\n")) {
      applyEnvLine(line);
    }
  } catch {
    // optional
  }
}

loadEnvFile(path.join(root, ".env.local"));
loadEnvFile(path.join(root, ".env"));

async function main(): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const connectionString = process.env.MANAGE_DATABASE_URL;

  if (!connectionString) {
    throw new Error("Missing required env: MANAGE_DATABASE_URL");
  }
  if (!email || !password) {
    throw new Error(
      "SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required to seed",
    );
  }
  if (password.length < 8) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters");
  }

  const { db, close } = createManageScriptClient(connectionString);

  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      console.log(
        `[seed-admin] user ${email} already exists — leaving unchanged`,
      );
      return;
    }

    const passwordHash = await hashWithArgon2(password);
    const id = createSystemId("USR");
    await db.insert(users).values({
      id,
      email,
      passwordHash,
      displayName: "Super Admin",
      isSuperAdmin: true,
    });
    console.log(`[seed-admin] created Super Admin ${email} (${id})`);
  } finally {
    await close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
