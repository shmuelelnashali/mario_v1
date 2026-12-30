import "server-only";

import { Pool } from "pg";

type GlobalPools = {
  managePool?: Pool;
  workPool?: Pool;
};

function globalPools(): GlobalPools {
  return globalThis as typeof globalThis & GlobalPools;
}

export function getOrCreatePool(
  key: "managePool" | "workPool",
  connectionString: string,
): Pool {
  const caches = globalPools();
  const existing = caches[key];
  if (existing) {
    return existing;
  }

  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  // Persist across Next.js HMR in development so we do not leak pools.
  caches[key] = pool;
  return pool;
}

export async function endPool(key: "managePool" | "workPool"): Promise<void> {
  const caches = globalPools();
  const pool = caches[key];
  if (!pool) {
    return;
  }
  caches[key] = undefined;
  await pool.end();
}
