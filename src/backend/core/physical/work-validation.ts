/**
 * Validation results on a work (enrichment) table: `validation_issues` per
 * row, and the reads the duplicate ("unique") check needs.
 * Docs (Hebrew): docs/validation.md
 */
import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { getWorkDb } from "@/core/db/work";

import { queryWorkReadOnly } from "./query";
import { ident } from "./work-rows";

/** One row's checked result: the failed checks, or null for "not checked". */
export type WorkValidationWrite = {
  rowId: string;
  issues: readonly unknown[] | null;
};

/**
 * Store many rows' results in one statement. The row_version is not bumped:
 * a result follows the values, it is not an edit of the row.
 */
export async function setWorkValidationIssues(input: {
  workTable: string;
  entries: readonly WorkValidationWrite[];
}): Promise<void> {
  if (input.entries.length === 0) return;
  const ids = input.entries.map((entry) => entry.rowId);
  const issues = input.entries.map((entry) =>
    entry.issues === null ? null : JSON.stringify(entry.issues),
  );
  await getWorkDb().execute(
    sql`UPDATE ${ident(input.workTable)} AS t
        SET validation_issues = v.issues::jsonb
        FROM unnest(
          ${sql.param(ids)}::text[],
          ${sql.param(issues)}::text[]
        ) AS v(row_id, issues)
        WHERE t.row_id = v.row_id`,
  );
}

/** The stored results of some rows (rows never checked are left out). */
export async function listWorkValidationIssues(input: {
  workTable: string;
  rowIds: readonly string[];
}): Promise<Map<string, unknown[]>> {
  if (input.rowIds.length === 0) return new Map();
  const rows = await queryWorkReadOnly(
    sql`SELECT row_id, validation_issues FROM ${ident(input.workTable)}
        WHERE row_id = ANY(${sql.param([...input.rowIds])})
          AND validation_issues IS NOT NULL`,
  );
  return new Map(
    rows.map((row) => [
      String(row.row_id),
      Array.isArray(row.validation_issues) ? row.validation_issues : [],
    ]),
  );
}

/** A column's value as the unique check compares it: text, trimmed. */
function trimmedValueSql(column: string): SQL {
  return sql`btrim(${ident(column)}::text)`;
}

type ColumnScope = {
  workTable: string;
  column: string;
  /** The rows of this target table; null for the rows with none yet. */
  targetTableId: string | null;
  /** Only these values; null for every value of the column. */
  values: readonly string[] | null;
};

function scopeWhereSql(input: ColumnScope): SQL {
  const value = trimmedValueSql(input.column);
  const only =
    input.values === null
      ? sql``
      : sql` AND ${value} = ANY(${sql.param([...input.values])})`;
  const table =
    input.targetTableId === null
      ? sql`target_table_id IS NULL`
      : sql`target_table_id = ${input.targetTableId}`;
  return sql`${table}
      AND ${ident(input.column)} IS NOT NULL AND ${value} <> ''${only}`;
}

/**
 * Values that appear in more than one row of a target table (or of the
 * unassigned rows), with how many rows hold each. Empty cells are never
 * duplicates.
 */
export async function countWorkDuplicates(
  input: ColumnScope,
): Promise<Map<string, number>> {
  if (input.values !== null && input.values.length === 0) return new Map();
  const value = trimmedValueSql(input.column);
  const rows = await queryWorkReadOnly(
    sql`SELECT ${value} AS value, count(*)::int AS rows
        FROM ${ident(input.workTable)}
        WHERE ${scopeWhereSql(input)}
        GROUP BY 1 HAVING count(*) > 1`,
  );
  return new Map(rows.map((row) => [String(row.value), Number(row.rows)]));
}

/**
 * Rows of a target table (or the unassigned rows) whose column holds one of
 * the given values.
 */
export async function listWorkRowIdsWithValues(
  input: ColumnScope & { values: readonly string[] },
): Promise<string[]> {
  if (input.values.length === 0) return [];
  const rows = await queryWorkReadOnly(
    sql`SELECT row_id FROM ${ident(input.workTable)}
        WHERE ${scopeWhereSql(input)}`,
  );
  return rows.map((row) => String(row.row_id));
}

/**
 * The WKT values PostGIS cannot read, or reads as an invalid geometry (a
 * self-crossing polygon, say): `try_cast_wkt` parses without throwing, then
 * `ST_IsValid` judges what it read — in a CASE, so a value that does not parse
 * never reaches `ST_GeomFromText` (an OR has no order). Compared trimmed.
 */
export async function listInvalidWkt(
  values: readonly string[],
): Promise<Set<string>> {
  const distinct = [...new Set(values.map((value) => value.trim()))].filter(
    Boolean,
  );
  if (distinct.length === 0) return new Set();
  const rows = await queryWorkReadOnly(
    sql`SELECT v AS value
        FROM unnest(${sql.param(distinct)}::text[]) AS v
        WHERE CASE
          WHEN try_cast_wkt(v) IS NULL THEN true
          ELSE NOT ST_IsValid(ST_GeomFromText(v))
        END`,
  );
  return new Set(rows.map((row) => String(row.value)));
}
