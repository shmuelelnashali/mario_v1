import "server-only";

import {
  commitRows,
  insertRows,
  type InsertRow,
  type OracleSession,
} from "@/core/oracle";
import {
  claimPublishRows,
  releasePublishRows,
  settlePublishRows,
  type PublishRow,
  type RefusedRow,
} from "@/core/physical";
import { errorFields } from "@/core/observability/error-fields";
import { logger } from "@/core/observability/logger";

import type { FeatureClassKind } from "./feature-class-name";
import { kindOfRow, toInsertRow } from "./row-values";
import type { TargetTable, WritableClasses } from "./target-table";

type ReadyRow = { row: PublishRow; insert: InsertRow };

type SortedRows = {
  byKind: Map<FeatureClassKind, ReadyRow[]>;
  refused: RefusedRow[];
};

function sortRows(
  rows: readonly PublishRow[],
  classes: WritableClasses,
): SortedRows {
  const sorted: SortedRows = { byKind: new Map(), refused: [] };
  for (const row of rows) {
    const found = kindOfRow(row);
    if ("reason" in found) {
      sorted.refused.push({ row_id: row.row_id, reason: found.reason });
      continue;
    }
    const target = classes.get(found.kind);
    // The kinds were listed before the first batch; approved rows do not change.
    if (!target) throw new Error("Row of a kind that was not checked");
    const converted = toInsertRow(row, target.columns);
    if ("reason" in converted) {
      sorted.refused.push({ row_id: row.row_id, reason: converted.reason });
      continue;
    }
    const group = sorted.byKind.get(found.kind) ?? [];
    group.push({ row, insert: converted.insert });
    sorted.byKind.set(found.kind, group);
  }
  return sorted;
}

type Outcome = { publishedIds: string[]; refused: RefusedRow[] };

async function insertKind(
  session: OracleSession,
  input: { classes: WritableClasses; kind: FeatureClassKind; rows: ReadyRow[] },
): Promise<Outcome> {
  const writable = input.classes.get(input.kind);
  if (!writable) throw new Error("Row of a kind that was not checked");
  const outcomes = await insertRows(session, {
    target: writable.target,
    columns: writable.columns.map((column) => column.insert),
    rows: input.rows.map((row) => row.insert),
  });
  const result: Outcome = { publishedIds: [], refused: [] };
  for (const [index, { row }] of input.rows.entries()) {
    const outcome = outcomes[index];
    const isThere =
      outcome?.kind === "inserted" ||
      // Written by an attempt that stopped before it could record it.
      (outcome?.kind === "exists" && row.was_started);
    if (isThere) {
      result.publishedIds.push(row.row_id);
    } else {
      result.refused.push({
        row_id: row.row_id,
        reason:
          outcome?.kind === "refused"
            ? outcome.reason
            : "The target already holds a row with this id",
      });
    }
  }
  return result;
}

/** Whether nothing of the open transaction can be in the target any more. */
async function hasRolledBack(session: OracleSession): Promise<boolean> {
  try {
    await session.connection.rollback();
    return true;
  } catch (error) {
    logger.warn({ err: errorFields(error) }, "Oracle rollback failed");
    return false;
  }
}

/**
 * Write the next rows of a target table: one Oracle transaction, then the
 * outcome of each row in the work DB. Returns how many rows it took; zero
 * means none are left.
 */
export async function writeBatch(
  session: OracleSession,
  input: { table: TargetTable; classes: WritableClasses; batchSize: number },
): Promise<number> {
  const { table, classes, batchSize } = input;
  const { workTable } = table.scope;
  const rows = await claimPublishRows(table.scope, {
    fieldKeys: table.fieldKeys,
    geometryField: table.geometryField,
    limit: batchSize,
  });
  if (rows.length === 0) return 0;
  const outcome: Outcome = { publishedIds: [], refused: [] };
  try {
    const { byKind, refused } = sortRows(rows, classes);
    outcome.refused.push(...refused);
    for (const [kind, group] of byKind) {
      const result = await insertKind(session, { classes, kind, rows: group });
      outcome.publishedIds.push(...result.publishedIds);
      outcome.refused.push(...result.refused);
    }
  } catch (error) {
    if (await hasRolledBack(session)) {
      const rowIds = rows
        .filter((row) => !row.was_started)
        .map((row) => row.row_id);
      await releasePublishRows({ workTable, rowIds });
    }
    throw error;
  }
  // A commit that fails may still have happened: the rows stay marked as begun.
  await commitRows(session);
  await settlePublishRows({ workTable, ...outcome });
  return rows.length;
}
