/**
 * Idempotent Super Admin and VIEW field seed for Playwright e2e.
 * Prefer E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD; fall back to SEED_ADMIN_*.
 *
 * Usage: pnpm seed-e2e
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { eq } from "drizzle-orm";

import { createManageScriptClient } from "../src/backend/core/db/create-manage-client";
import { createSystemId } from "../src/backend/core/create-system-id";
import { fieldDefinitions } from "../src/backend/core/db/schema/manage/field-definitions";
import { users } from "../src/backend/core/db/schema/manage/users";
import { hashWithArgon2 } from "../src/backend/core/security/argon2-params";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// VIEW queries require these library keys, which are unique across the library.
const VIEW_FIELD_KEYS = ["entity_id", "last_update_mizpe", "e2e_geometry"];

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
  const email = (process.env.E2E_ADMIN_EMAIL ?? process.env.SEED_ADMIN_EMAIL)
    ?.trim()
    .toLowerCase();
  const password =
    process.env.E2E_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD;
  const connectionString = process.env.MANAGE_DATABASE_URL;

  if (!connectionString) {
    throw new Error("Missing required env: MANAGE_DATABASE_URL");
  }
  if (!email || !password) {
    throw new Error(
      "E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD (or SEED_ADMIN_*) are required to seed",
    );
  }
  if (password.length < 8) {
    throw new Error("E2E admin password must be at least 8 characters");
  }

  const { db, close } = createManageScriptClient(connectionString);

  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    let userId = existing[0]?.id;
    if (userId) {
      console.log(
        `[seed-e2e] user ${email} already exists — leaving unchanged`,
      );
    } else {
      const passwordHash = await hashWithArgon2(password);
      userId = createSystemId("USR");
      await db.insert(users).values({
        id: userId,
        email,
        passwordHash,
        displayName: "E2E Admin",
        isSuperAdmin: true,
      });
      console.log(`[seed-e2e] created Super Admin ${email} (${userId})`);
    }

    const adminId = userId;
    await db
      .insert(fieldDefinitions)
      .values(
        VIEW_FIELD_KEYS.map((key) => ({
          id: createSystemId("FLD"),
          key,
          labelHe: key,
          status: "approved",
          proposedBy: adminId,
          decidedBy: adminId,
          decidedAt: new Date(),
        })),
      )
      .onConflictDoNothing({ target: fieldDefinitions.key });
  } finally {
    await close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
