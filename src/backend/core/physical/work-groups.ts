import "server-only";

import { sql, type SQL } from "drizzle-orm";

import type { WorkTx } from "@/core/db/uow";

import { ident, joinSql } from "./work-rows";
import { stageSql, type WritableStage } from "./work-stage";

/**
 * Editing many work rows at once, one statement per step however many rows:
 * rows that agree on the columns an edit reads get the same patch, so the
 * edit is planned per distinct combination of those columns, not per row.
 */

const TABLE_ALIAS = "mario_t";
const MATCH_ALIAS = "mario_m";

/** One distinct combination of the columns an edit reads. */
export type WorkGroup = {
  targetTableId: string | null;
  fields: Record<string, string | null>;
};

/** What every row of one group gets. A column left out keeps its value. */
export type WorkGroupPatch = {
  group: WorkGroup;
  patch: Record<string, string | null>;
};

type GroupScope = {
  workTable: string;
  /** A query returning the `row_id`s in scope. */
  rowIds: SQL;
  /** The columns a group is told apart by. */
  matchKeys: readonly string[];
  /** The stages the caller may write; rows of any other are left out. */
  stages: readonly WritableStage[];
};

function column(alias: string, name: string): SQL {
  return sql`${sql.identifier(alias)}.${ident(name)}`;
}

/** Rows in scope that the caller may write. */
function scopeSql(scope: GroupScope): SQL {
  return sql`${stageSql(scope.stages, TABLE_ALIAS)} AND ${column(TABLE_ALIAS, "row_id")} IN (${scope.rowIds})`;
}

/**
 * The distinct groups among the rows in scope, at most `limit + 1` of them
 * (so a caller can tell "over the limit" from "exactly at it").
 */
export async function listWorkGroups(
  tx: WorkTx,
  input: GroupScope & { limit: number },
): Promise<WorkGroup[]> {
  const columns = [
    sql`${column(TABLE_ALIAS, "target_table_id")} AS g_target`,
    ...input.matchKeys.map(
      (key, index) =>
        sql`${column(TABLE_ALIAS, key)} AS ${sql.identifier(`g_${index}`)}`,
    ),
  ];
  const result = await tx.execute<Record<string, string | null>>(
    sql`SELECT DISTINCT ${joinSql(columns, ", ")}
          FROM ${ident(input.workTable)} AS ${sql.identifier(TABLE_ALIAS)}
         WHERE ${scopeSql(input)}
         LIMIT ${input.limit + 1}`,
  );
  return result.rows.map((row) => ({
    targetTableId: row.g_target ?? null,
    fields: Object.fromEntries(
      input.matchKeys.map((key, index) => [key, row[`g_${index}`] ?? null]),
    ),
  }));
}

/**
 * Write each group's patch into the rows in scope that match it, in one
 * statement. A row whose values already equal its patch is left untouched.
 * Returns the ids of the rows that changed.
 */
export async function patchWorkGroups(
  tx: WorkTx,
  input: GroupScope & { patches: readonly WorkGroupPatch[] },
): Promise<string[]> {
  const patches = input.patches.filter(
    (entry) => Object.keys(entry.patch).length > 0,
  );
  if (patches.length === 0) return [];
  const setKeys = [...new Set(patches.flatMap((p) => Object.keys(p.patch)))];
  const t = (name: string) => column(TABLE_ALIAS, name);
  const m = (name: string) =>
    sql`${sql.identifier(MATCH_ALIAS)}.${sql.identifier(name)}`;

  // One array per column of the match table, so the parameter count does
  // not grow with the number of groups.
  const arrays: SQL[] = [
    sql`${sql.param(patches.map((p) => p.group.targetTableId))}::text[]`,
    ...input.matchKeys.map(
      (key) =>
        sql`${sql.param(patches.map((p) => p.group.fields[key] ?? null))}::text[]`,
    ),
    ...setKeys.map(
      (key) =>
        sql`${sql.param(patches.map((p) => Object.hasOwn(p.patch, key)))}::boolean[]`,
    ),
    ...setKeys.map(
      (key) =>
        sql`${sql.param(patches.map((p) => p.patch[key] ?? null))}::text[]`,
    ),
  ];
  const names = [
    "g_target",
    ...input.matchKeys.map((_, i) => `o_${i}`),
    ...setKeys.map((_, i) => `s_${i}`),
    ...setKeys.map((_, i) => `v_${i}`),
  ].map((name) => sql`${sql.identifier(name)}`);

  const sets = setKeys.map(
    (key, i) =>
      sql`${ident(key)} = CASE WHEN ${m(`s_${i}`)} THEN ${m(`v_${i}`)} ELSE ${t(key)} END`,
  );
  const matches = [
    sql`${t("target_table_id")} IS NOT DISTINCT FROM ${m("g_target")}`,
    ...input.matchKeys.map(
      (key, i) => sql`${t(key)} IS NOT DISTINCT FROM ${m(`o_${i}`)}`,
    ),
  ];
  const differs = setKeys.map(
    (key, i) =>
      sql`(${m(`s_${i}`)} AND ${t(key)} IS DISTINCT FROM ${m(`v_${i}`)})`,
  );

  const result = await tx.execute<{ row_id: string }>(
    sql`WITH changed AS (
          UPDATE ${ident(input.workTable)} AS ${sql.identifier(TABLE_ALIAS)}
             SET ${joinSql(sets, ", ")}, row_version = ${t("row_version")} + 1
            FROM unnest(${joinSql(arrays, ", ")})
                 AS ${sql.identifier(MATCH_ALIAS)}(${joinSql(names, ", ")})
           WHERE ${scopeSql(input)}
             AND ${joinSql(matches, " AND ")}
             AND (${joinSql(differs, " OR ")})
          RETURNING ${t("row_id")} AS row_id
        )
        SELECT row_id FROM changed`,
  );
  return result.rows.map((row) => String(row.row_id));
}
