import "server-only";

import oracledb from "oracledb";
import type { BindParameters, Connection } from "oracledb";

import { loadOracleConfig } from "../config";
import { errorFields } from "../observability/error-fields";
import { logger } from "../observability/logger";
import { OracleError } from "./errors";

/** Longest a single round trip may take before it counts as a lost server. */
const CALL_TIMEOUT_MS = 5 * 60 * 1000;

export type OracleSession = {
  connection: Connection;
  /** The account the session is open for, upper case. */
  owner: string;
};

let isClientReady = false;

function prepareClient(clientLibDir: string | null): void {
  if (isClientReady) return;
  if (clientLibDir) oracledb.initOracleClient({ libDir: clientLibDir });
  isClientReady = true;
}

/** Run a driver call; whatever it throws comes out as an OracleError. */
export async function oracleCall<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    throw new OracleError(error);
  }
}

/**
 * One session as a table owner, closed at the end. Not pooled: a publish needs
 * one session per owner, for as long as it writes to that owner's tables.
 */
export async function withOracleSession<T>(
  credentials: { owner: string; password: string },
  fn: (session: OracleSession) => Promise<T>,
): Promise<T> {
  const config = loadOracleConfig();
  if (!config) throw new Error("Missing required env: ORACLE_DATABASE_URL");
  prepareClient(config.clientLibDir);
  const connection = await oracleCall(() =>
    oracledb.getConnection({
      user: credentials.owner,
      password: credentials.password,
      connectString: config.connectString,
    }),
  );
  connection.callTimeout = CALL_TIMEOUT_MS;
  try {
    return await fn({ connection, owner: credentials.owner });
  } finally {
    // Closing rolls back what was not committed.
    await connection.close().catch((error: unknown) => {
      logger.warn(
        { err: errorFields(error) },
        "Failed to close an Oracle session",
      );
    });
  }
}

/** Rows of a dictionary query, as objects keyed by upper-case column name. */
export async function queryOracle(
  { connection }: OracleSession,
  sql: string,
  binds: BindParameters,
): Promise<Record<string, unknown>[]> {
  const result = await oracleCall(() =>
    connection.execute<Record<string, unknown>>(sql, binds, {
      outFormat: oracledb.OUT_FORMAT_OBJECT,
      fetchTypeHandler: (column) =>
        column.dbType === oracledb.DB_TYPE_CLOB ||
        column.dbType === oracledb.DB_TYPE_NCLOB
          ? { type: oracledb.STRING }
          : undefined,
    }),
  );
  return result.rows ?? [];
}
