/**
 * Script/CLI manage DB client (no `server-only`).
 * App runtime must use getManageDb() from ./manage instead.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as manageSchema from "./schema/manage";

export type ManageScriptClient = {
  db: ReturnType<typeof createDb>;
  close: () => Promise<void>;
};

function createDb(pool: Pool) {
  return drizzle({ client: pool, schema: manageSchema });
}

export function createManageScriptClient(
  connectionString: string,
): ManageScriptClient {
  const pool = new Pool({
    connectionString,
    max: 2,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  });
  return {
    db: createDb(pool),
    close: async () => {
      await pool.end();
    },
  };
}
