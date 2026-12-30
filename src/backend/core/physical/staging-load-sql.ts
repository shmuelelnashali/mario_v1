import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { assertSafeSqlIdent } from "./identifiers";
import { castFromTextSql, type TypedColumn } from "./staging-sql";

/** Raw geometry lives in one PostGIS column on the project's EPSG:4326 grid. */
const GEOMETRY_COLUMN = "geom";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type InsertRawFromLoadInput = {
  rawPhysicalName: string;
  loadTableName: string;
  columns: TypedColumn[];
  geometryColumn?: string;
};

function ident(name: string): SQL {
  return sql`${sql.identifier(assertSafeSqlIdent(name))}`;
}

function comma(): SQL {
  return sql`, `;
}

function assertUuidLiteral(value: string): string {
  if (!UUID_PATTERN.test(value)) {
    throw new Error("Invalid mario_id for load batch");
  }
  return value.toLowerCase();
}

/**
 * Geometry text is GeoJSON when it starts with `{`, otherwise WKT. Empty text
 * and a JSON `null` stay NULL.
 */
function geomFromSourceText(column: string): SQL {
  const cell = ident(column);
  const trimmed = sql.join([sql`btrim(`, cell, sql`)`]);
  return sql.join([
    sql`ST_SetSRID(CASE WHEN `,
    trimmed,
    sql` IN ('', 'null') THEN NULL WHEN left(`,
    trimmed,
    sql`, 1) = '{' THEN ST_GeomFromGeoJSON(`,
    cell,
    sql`) ELSE ST_GeomFromText(`,
    trimmed,
    sql`) END, 4326)`,
  ]);
}

function rawFromLoadColumns(input: InsertRawFromLoadInput): {
  target: SQL[];
  selected: SQL[];
} {
  const target = [
    ident("mario_id"),
    ident("mario_row_no"),
    ...input.columns.map((column) => ident(column.name)),
  ];
  const selected = [
    ident("mario_id"),
    ident("mario_row_no"),
    ...input.columns.map((column) =>
      castFromTextSql(column.name, column.pgType),
    ),
  ];
  if (input.geometryColumn) {
    target.push(ident(GEOMETRY_COLUMN));
    selected.push(geomFromSourceText(input.geometryColumn));
  }
  return { target, selected };
}

/**
 * Load table → raw table in one pass: typed columns cast from text, and
 * GeoJSON or WKT text turned into PostGIS geom when the source has geometry
 * (read as EPSG:4326; an empty or JSON `null` geometry stays NULL, a
 * malformed one fails the statement, and with it the import).
 */
export function insertRawFromLoadSql(input: InsertRawFromLoadInput): SQL {
  const { target, selected } = rawFromLoadColumns(input);
  return sql.join([
    sql`INSERT INTO `,
    ident(input.rawPhysicalName),
    sql` (`,
    sql.join(target, comma()),
    sql`) SELECT `,
    sql.join(selected, comma()),
    sql` FROM `,
    ident(input.loadTableName),
  ]);
}

/**
 * One load→raw batch ordered by mario_id. `afterMarioId` is exclusive; null
 * starts from the first row. Returns inserted count and the last mario_id so
 * geometry conversion can report progress mid-import.
 */
export function insertRawFromLoadBatchSql(
  input: InsertRawFromLoadInput & {
    afterMarioId: string | null;
    limit: number;
  },
): SQL {
  const { target, selected } = rawFromLoadColumns(input);
  const fromClause = input.afterMarioId
    ? sql.join([
        sql` FROM `,
        ident(input.loadTableName),
        sql` WHERE `,
        ident("mario_id"),
        sql` > `,
        sql.raw(`'${assertUuidLiteral(input.afterMarioId)}'::uuid`),
      ])
    : sql.join([sql` FROM `, ident(input.loadTableName)]);
  const limit = Math.max(1, Math.floor(input.limit));
  return sql.join([
    sql`WITH inserted AS (INSERT INTO `,
    ident(input.rawPhysicalName),
    sql` (`,
    sql.join(target, comma()),
    sql`) SELECT `,
    sql.join(selected, comma()),
    fromClause,
    sql` ORDER BY `,
    ident("mario_id"),
    sql` LIMIT `,
    sql.raw(String(limit)),
    sql` RETURNING `,
    ident("mario_id"),
    sql`) SELECT count(*)::text AS count, max(`,
    ident("mario_id"),
    sql`::text) AS last_id FROM inserted`,
  ]);
}
