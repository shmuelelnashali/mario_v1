import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { getWorkDb } from "@/core/db/work";

import { queryWorkReadOnly } from "./query";
import { ident, joinSql } from "./work-rows";

/** The approved rows of a Commit, on their way to the external target. */

/** Rows of one Commit that go to one target table. */
export type CommitRowsScope = {
  workTable: string;
  commitId: string;
  targetTableId: string;
};

export type PublishRow = {
  row_id: string;
  /** A write of this row began before: the target may already hold it. */
  was_started: boolean;
  fields: Record<string, string | null>;
  geometry: PublishGeometry | null;
};

export type PublishGeometry = {
  /** Upper case, as `POINT` or `MULTIPOLYGON`; null when it cannot be read. */
  type: string | null;
  is_empty: boolean;
  dimensions: number;
  wkb: Buffer | null;
};

export type RefusedRow = { row_id: string; reason: string };

/** Rows with neither outcome yet, on the unaliased work table. */
const WAITING = sql.raw("published_at IS NULL AND publish_error IS NULL");

function scopeSql(scope: CommitRowsScope): SQL {
  return sql`commit_id = ${scope.commitId} AND target_table_id = ${scope.targetTableId}`;
}

/** The geometry a WKT column holds; null for text that is not WKT. */
function geometrySql(column: string): SQL {
  return sql`ST_GeomFromText(try_cast_wkt(${ident(column)}))`;
}

function toGeometry(row: Record<string, unknown>): PublishGeometry | null {
  if (row.mario_has_geometry !== true) return null;
  return {
    type:
      typeof row.mario_geometry_type === "string"
        ? row.mario_geometry_type
        : null,
    is_empty: row.mario_is_empty === true,
    dimensions: Number(row.mario_dimensions ?? 0),
    wkb: Buffer.isBuffer(row.mario_wkb) ? row.mario_wkb : null,
  };
}

/**
 * Take the next rows to write, marking first that their write begins: after a
 * crash the mark tells a row that may already be in the target from a new one.
 */
export async function claimPublishRows(
  scope: CommitRowsScope,
  input: {
    fieldKeys: readonly string[];
    geometryField: string | null;
    limit: number;
  },
): Promise<PublishRow[]> {
  const geometry = input.geometryField;
  const columns = [
    sql`t.row_id`,
    sql`picked.was_started`,
    ...input.fieldKeys.map((key) => sql`t.${ident(key)}`),
    ...(geometry
      ? [
          sql`coalesce(trim(t.${ident(geometry)}), '') <> '' AS mario_has_geometry`,
          sql`GeometryType(picked.geom) AS mario_geometry_type`,
          sql`ST_IsEmpty(picked.geom) AS mario_is_empty`,
          sql`ST_NDims(picked.geom) AS mario_dimensions`,
          sql`ST_AsBinary(picked.geom, 'NDR') AS mario_wkb`,
        ]
      : []),
  ];
  const result = await getWorkDb().execute<Record<string, unknown>>(
    sql`WITH picked AS MATERIALIZED (
          SELECT row_id, publish_started_at IS NOT NULL AS was_started,
                 ${geometry ? geometrySql(geometry) : sql`NULL`} AS geom
          FROM ${ident(scope.workTable)}
          WHERE ${scopeSql(scope)} AND ${WAITING}
          ORDER BY row_id LIMIT ${input.limit}
        )
        UPDATE ${ident(scope.workTable)} AS t
        SET publish_started_at = coalesce(t.publish_started_at, now())
        FROM picked
        WHERE t.row_id = picked.row_id AND t.commit_id = ${scope.commitId}
          AND t.published_at IS NULL
        RETURNING ${joinSql(columns, ", ")}`,
  );
  return result.rows.map((row) => ({
    row_id: String(row.row_id),
    was_started: row.was_started === true,
    fields: Object.fromEntries(
      input.fieldKeys.map((key) => {
        const value = row[key];
        return [key, typeof value === "string" ? value : null];
      }),
    ),
    geometry: toGeometry(row),
  }));
}

/** Record what became of claimed rows, in one statement. */
export async function settlePublishRows(input: {
  workTable: string;
  publishedIds: readonly string[];
  refused: readonly RefusedRow[];
}): Promise<void> {
  const ids = [
    ...input.publishedIds,
    ...input.refused.map((row) => row.row_id),
  ];
  if (ids.length === 0) return;
  const reasons = [
    ...input.publishedIds.map(() => null),
    ...input.refused.map((row) => row.reason),
  ];
  // A refused row is not in the target, so its write counts as never begun.
  await getWorkDb().execute(
    sql`UPDATE ${ident(input.workTable)} AS t
        SET published_at = CASE WHEN v.reason IS NULL THEN now() END,
            publish_error = v.reason,
            publish_started_at =
              CASE WHEN v.reason IS NULL THEN t.publish_started_at END
        FROM unnest(${sql.param(ids)}::text[], ${sql.param(reasons)}::text[])
          AS v(row_id, reason)
        WHERE t.row_id = v.row_id AND t.published_at IS NULL`,
  );
}

/** Undo a claim, for rows that certainly did not reach the target. */
export async function releasePublishRows(input: {
  workTable: string;
  rowIds: readonly string[];
}): Promise<void> {
  if (input.rowIds.length === 0) return;
  await getWorkDb().execute(
    sql`UPDATE ${ident(input.workTable)} SET publish_started_at = NULL
        WHERE row_id = ANY(${sql.param([...input.rowIds])})
          AND published_at IS NULL`,
  );
}

type CommitRowsRef = { workTable: string; commitId: string };

export async function countCommitRows(
  ref: CommitRowsRef,
): Promise<{ published: number; refused: number }> {
  const [row] = await queryWorkReadOnly(
    sql`SELECT count(published_at)::int AS published,
               count(publish_error)::int AS refused
        FROM ${ident(ref.workTable)} WHERE commit_id = ${ref.commitId}`,
  );
  return {
    published: Number(row?.published ?? 0),
    refused: Number(row?.refused ?? 0),
  };
}

/**
 * The kinds of geometry among the rows still to be written; `null` for rows
 * without one. Text that is not a geometry is left out.
 */
export async function listCommitGeometryTypes(
  scope: CommitRowsScope,
  geometryField: string | null,
): Promise<(string | null)[]> {
  const type = geometryField
    ? sql`GeometryType(${geometrySql(geometryField)})`
    : sql`NULL::text`;
  const isReadable = geometryField
    ? sql`(coalesce(trim(${ident(geometryField)}), '') = ''
           OR try_cast_wkt(${ident(geometryField)}) IS NOT NULL)`
    : sql`true`;
  const rows = await queryWorkReadOnly(
    sql`SELECT DISTINCT ${type} AS geometry_type
        FROM ${ident(scope.workTable)}
        WHERE ${scopeSql(scope)} AND ${WAITING} AND ${isReadable}`,
  );
  return rows.map((row) =>
    typeof row.geometry_type === "string" ? row.geometry_type : null,
  );
}

export async function listRefusedRows(
  ref: CommitRowsRef,
  limit: number,
): Promise<RefusedRow[]> {
  const rows = await queryWorkReadOnly(
    sql`SELECT row_id, publish_error FROM ${ident(ref.workTable)}
        WHERE commit_id = ${ref.commitId} AND publish_error IS NOT NULL
        ORDER BY row_id LIMIT ${limit}`,
  );
  return rows.map((row) => ({
    row_id: String(row.row_id),
    reason: String(row.publish_error),
  }));
}

/** Let refused rows be written again. */
export async function clearRefusedRows(ref: CommitRowsRef): Promise<void> {
  await getWorkDb().execute(
    sql`UPDATE ${ident(ref.workTable)} SET publish_error = NULL
        WHERE commit_id = ${ref.commitId} AND publish_error IS NOT NULL`,
  );
}
