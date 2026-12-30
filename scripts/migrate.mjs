#!/usr/bin/env node
/**
 * Apply Drizzle migrations for manage and/or work stores.
 * Does not run on next dev — invoke explicitly (CI / deploy / local).
 *
 * Usage:
 *   node scripts/migrate.mjs
 *   node scripts/migrate.mjs manage
 *   node scripts/migrate.mjs work
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function stripQuotes(value) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function applyEnvLine(line) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) {
    return;
  }
  const eq = trimmed.indexOf("=");
  if (eq <= 0) {
    return;
  }
  const key = trimmed.slice(0, eq).trim();
  const value = stripQuotes(trimmed.slice(eq + 1).trim());
  if (process.env[key] === undefined) {
    process.env[key] = value;
  }
}

function loadEnvFile(filePath) {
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

const stores = {
  manage: {
    env: "MANAGE_DATABASE_URL",
    config: "drizzle.manage.config.ts",
  },
  work: {
    env: "WORK_DATABASE_URL",
    config: "drizzle.work.config.ts",
  },
};

function migrateStore(name) {
  const spec = stores[name];
  if (!process.env[spec.env]) {
    throw new Error(`Missing required env: ${spec.env}`);
  }

  console.log(`[${name}] drizzle-kit migrate (${spec.config})`);
  const result = spawnSync(
    "pnpm",
    ["exec", "drizzle-kit", "migrate", `--config=${spec.config}`],
    {
      cwd: root,
      stdio: "inherit",
      env: process.env,
      // pnpm is a .cmd shim on Windows; spawn needs a shell to resolve it.
      shell: process.platform === "win32",
    },
  );
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`[${name}] migrate failed`);
  }
  console.log(`[${name}] done`);
}

async function main() {
  const arg = process.argv[2];
  const targets = arg ? [arg] : ["manage", "work"];

  for (const target of targets) {
    if (!stores[target]) {
      throw new Error(`Unknown store "${target}". Use manage | work.`);
    }
    migrateStore(target);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
