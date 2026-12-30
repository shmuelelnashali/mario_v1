import "server-only";

import oracledb from "oracledb";
import type { BindDefinition, Connection } from "oracledb";

import { oracleCall, type OracleSession } from "./connection";
import {
  oracleErrorCode,
  oracleErrorSummary,
  violatedConstraint,
} from "./errors";
import type { FeatureClass } from "./feature-class";

/** Names read from the dictionary or built from checked keys; quoted anyway. */
const SAFE_NAME = /^[A-Z][A-Z0-9_$#]*$/;

/** Longest RAW and text Oracle takes in SQL with its default settings. */
const MAX_INLINE_BYTES = 2000;

/** Above the longest inline text, so the driver sends the value as a stream. */
const STREAMED_TEXT_SIZE = 40_000;

/** What the database fills in where the row has no value of its own. */
export type ServerValue = "utc_now" | "database_now" | "session_user";

export type InsertColumn = {
  name: string;
  kind: "text" | "number" | "timestamp" | "server";
  /** For `server`: the value. For `timestamp`: used when the row has none. */
  serverValue?: ServerValue;
};

/** One row: a value per bound column, in the order of the columns. */
export type InsertRow = {
  /** `YYYY-MM-DD HH24:MI:SS.FF3` for a timestamp. */
  values: (string | number | null)[];
  wkb: Buffer | null;
};

export type InsertOutcome =
  | { kind: "inserted" }
  /** The target already holds a row with this ENTITY_ID. */
  | { kind: "exists" }
  | { kind: "refused"; reason: string };

const SERVER_SQL: Record<ServerValue, string> = {
  utc_now: "SYS_EXTRACT_UTC(SYSTIMESTAMP)",
  database_now: "CAST(SYSTIMESTAMP AS TIMESTAMP)",
  session_user: "USER",
};

export function quoteOracleName(name: string): string {
  if (!SAFE_NAME.test(name)) throw new Error("Unsafe Oracle identifier");
  return `"${name}"`;
}

function columnSql(column: InsertColumn, bind: string): string {
  const fallback = column.serverValue ? SERVER_SQL[column.serverValue] : null;
  switch (column.kind) {
    case "server":
      return fallback ?? "NULL";
    case "timestamp": {
      const value = `TO_TIMESTAMP(${bind}, 'YYYY-MM-DD HH24:MI:SS.FF3')`;
      return fallback ? `COALESCE(${value}, ${fallback})` : value;
    }
    case "text":
    case "number":
      return bind;
  }
}

/** Text goes last: Oracle takes no plain bind after a streamed one (ORA-24816). */
function bindOrder(columns: readonly InsertColumn[]): number[] {
  const indexes = columns.map((_, index) => index);
  const isText = (index: number) => columns[index]?.kind === "text";
  return [
    ...indexes.filter((index) => !isText(index)),
    ...indexes.filter(isText),
  ];
}

/** The INSERT Esri documents for data registered with the geodatabase. */
export function insertSql(
  target: Pick<FeatureClass, "owner" | "tableName" | "structure">,
  columns: readonly InsertColumn[],
): string {
  const { rowIdColumn, shape } = target.structure;
  if (!rowIdColumn) throw new Error("Target has no row id column");
  const owner = quoteOracleName(target.owner);
  const table = quoteOracleName(target.tableName);
  const names = [quoteOracleName(rowIdColumn)];
  const values = [
    `sde.gdb_util.next_rowid('${target.owner}', '${target.tableName}')`,
  ];
  let binds = 0;
  if (shape) {
    names.push(quoteOracleName(shape.column));
    binds += 1;
    values.push(`sde.st_geomfromwkb(:${binds}, ${Math.trunc(shape.srid)})`);
  }
  for (const index of bindOrder(columns)) {
    const column = columns[index];
    if (!column) continue;
    names.push(quoteOracleName(column.name));
    if (column.kind !== "server") binds += 1;
    values.push(columnSql(column, `:${binds}`));
  }
  return `INSERT INTO ${owner}.${table} (${names.join(", ")}) VALUES (${values.join(", ")})`;
}

function textDefinition(values: readonly unknown[]): BindDefinition {
  let bytes = 1;
  for (const value of values) {
    if (typeof value === "string") {
      bytes = Math.max(bytes, Buffer.byteLength(value, "utf8"));
    }
  }
  return {
    type: oracledb.DB_TYPE_NVARCHAR,
    maxSize:
      bytes <= MAX_INLINE_BYTES ? bytes : Math.max(bytes, STREAMED_TEXT_SIZE),
  };
}

function wkbDefinition(rows: readonly InsertRow[]): BindDefinition {
  const longest = Math.max(1, ...rows.map((row) => row.wkb?.length ?? 0));
  // Small shapes go inline: a temporary LOB costs a round trip per row.
  return longest <= MAX_INLINE_BYTES
    ? { type: oracledb.DB_TYPE_RAW, maxSize: longest }
    : { type: oracledb.DB_TYPE_BLOB };
}

function definitionOf(
  kind: InsertColumn["kind"],
  values: readonly unknown[],
): BindDefinition {
  switch (kind) {
    case "number":
      return { type: oracledb.DB_TYPE_NUMBER };
    case "timestamp":
      return { type: oracledb.DB_TYPE_VARCHAR, maxSize: 30 };
    case "text":
    case "server":
      return textDefinition(values);
  }
}

function batchBinds(
  target: Pick<FeatureClass, "structure">,
  columns: readonly InsertColumn[],
  rows: readonly InsertRow[],
) {
  const order = bindOrder(columns).filter(
    (index) => columns[index]?.kind !== "server",
  );
  const definitions = order.map((index) =>
    definitionOf(
      columns[index]?.kind ?? "text",
      rows.map((row) => row.values[index]),
    ),
  );
  const values = rows.map((row) => order.map((i) => row.values[i] ?? null));
  if (!target.structure.shape) return { definitions, values };
  return {
    definitions: [wkbDefinition(rows), ...definitions],
    values: rows.map((row, index) => [row.wkb, ...(values[index] ?? [])]),
  };
}

function outcomeOf(
  message: string,
  entityIdConstraints: readonly string[],
): InsertOutcome {
  const constraint = violatedConstraint(message);
  const isSameEntity =
    oracleErrorCode(message) === "ORA-00001" &&
    constraint !== null &&
    entityIdConstraints.includes(constraint);
  return isSameEntity
    ? { kind: "exists" }
    : { kind: "refused", reason: oracleErrorSummary(message) };
}

/**
 * Insert rows into one target, without committing. A row the database refuses
 * does not stop the others; each row's outcome is at its own position.
 */
export async function insertRows(
  { connection }: OracleSession,
  input: {
    target: FeatureClass;
    columns: readonly InsertColumn[];
    rows: readonly InsertRow[];
  },
): Promise<InsertOutcome[]> {
  const { target, columns, rows } = input;
  if (rows.length === 0) return [];
  const { definitions, values } = batchBinds(target, columns, rows);
  const result = await oracleCall(() =>
    connection.executeMany(insertSql(target, columns), values, {
      autoCommit: false,
      batchErrors: true,
      bindDefs: definitions,
    }),
  );
  const outcomes = rows.map((): InsertOutcome => ({ kind: "inserted" }));
  for (const error of result.batchErrors ?? []) {
    if (error.offset === undefined) continue;
    outcomes[error.offset] = outcomeOf(
      error.message,
      target.entityIdConstraints,
    );
  }
  return outcomes;
}

export async function commitRows({
  connection,
}: {
  connection: Pick<Connection, "commit">;
}): Promise<void> {
  await oracleCall(() => connection.commit());
}
