import "server-only";

import { loadManageDatabaseUrl } from "../config";
import { getOrCreatePool } from "./pool";

/**
 * Session lock on the manage DB. The lock and unlock must share one
 * connection: a pool query would return the connection before unlock.
 */
export async function withManageAdvisoryLock<T>(
  key: string,
  fn: () => Promise<T>,
): Promise<T> {
  const pool = getOrCreatePool("managePool", loadManageDatabaseUrl());
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [
      key,
    ]);
    return await fn();
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [
        key,
      ]);
    } finally {
      client.release();
    }
  }
}
