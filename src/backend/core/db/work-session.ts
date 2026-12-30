import "server-only";

import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import type { SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { PgDialect } from "drizzle-orm/pg-core";
import type { PoolClient } from "pg";
import { from as copyFrom } from "pg-copy-streams";

import { loadWorkDatabaseUrl } from "../config";
import { getOrCreatePool } from "./pool";
import * as workSchema from "./schema/work";

const dialect = new PgDialect();

function createSessionDb(client: PoolClient) {
  return drizzle({ client, schema: workSchema });
}

export type WorkConnection = {
  db: ReturnType<typeof createSessionDb>;
  copyCsv: (statement: SQL, source: Readable) => Promise<void>;
};

/**
 * One checked-out work connection, with Drizzle bound to that client rather
 * than the pool. `COPY FROM STDIN` has to share the session of the temp load
 * table, and Drizzle does not stream COPY itself.
 */
export async function withWorkConnection<T>(
  fn: (connection: WorkConnection) => Promise<T>,
): Promise<T> {
  const pool = getOrCreatePool("workPool", loadWorkDatabaseUrl());
  const client = await pool.connect();
  const db = createSessionDb(client);
  try {
    return await fn({
      db,
      copyCsv(statement, source) {
        const inbound = client.query(copyFrom(copyStatement(statement)));
        return pipeline(source, inbound);
      },
    });
  } finally {
    client.release();
  }
}

/** COPY cannot carry bind parameters; every identifier is inlined. */
function copyStatement(statement: SQL): string {
  const query = dialect.sqlToQuery(statement);
  if (query.params.length > 0) {
    throw new Error("COPY statements cannot use bind parameters");
  }
  return query.sql;
}
