/**
 * Apply both stores' migrations with drizzle-orm alone, for the production
 * image, which has no drizzle-kit. Same journal table as `pnpm migrate`.
 *
 * Usage: node scripts/migrate-prod.mjs
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const stores = [
  { name: "manage", env: "MANAGE_DATABASE_URL" },
  { name: "work", env: "WORK_DATABASE_URL" },
];

async function migrateStore({ name, env }) {
  const connectionString = process.env[env];
  if (!connectionString) {
    throw new Error(`Missing required env: ${env}`);
  }
  const pool = new pg.Pool({ connectionString, max: 1 });
  try {
    await migrate(drizzle(pool), {
      migrationsFolder: path.join(root, "src/backend/migrations", name),
      migrationsSchema: "drizzle",
      migrationsTable: "__drizzle_migrations",
    });
    console.log(`[${name}] migrations applied`);
  } finally {
    await pool.end();
  }
}

for (const store of stores) {
  await migrateStore(store);
}
