import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { getWorkDb } from "@/core/db/work";

export type WorkRecord = Record<string, unknown>;

/** Upper bound for a single read on work PG. */
const READ_STATEMENT_TIMEOUT_MS = 10_000;

/**
 * Run a query on work PG inside a READ ONLY transaction with a statement
 * timeout: a write (or runaway scan) fails in the database, not by convention.
 */
export async function queryWorkReadOnly(query: SQL): Promise<WorkRecord[]> {
  return getWorkDb().transaction(
    async (tx) => {
      await tx.execute(
        sql.raw(`SET LOCAL statement_timeout = ${READ_STATEMENT_TIMEOUT_MS}`),
      );
      const result = await tx.execute<WorkRecord>(query);
      return result.rows;
    },
    { accessMode: "read only" },
  );
}
