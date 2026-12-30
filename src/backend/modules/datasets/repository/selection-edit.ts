import "server-only";

import { sql } from "drizzle-orm";

import { withWorkUow, type WorkTx } from "@/core/db/uow";
import {
  listWorkGroups,
  listWorkRowsAfter,
  patchWorkGroups,
  stagingAreaSql,
  stagingJoinSql,
  stagingRowIdSql,
} from "@/core/physical";
import type {
  StagingPair,
  WorkGroup,
  WorkGroupPatch,
  WorkRow,
  WritableStage,
} from "@/core/physical";
import { compileSelection } from "@/core/query";
import type { SelectionRound } from "@/core/query";
import { filterColumnsFor } from "@/modules/filters/public";

import { listPairColumns } from "./rows";

/** More distinct combinations than this is not an edit a person meant. */
const MAX_GROUPS = 10_000;

/** Rows written per statement: progress is reported between them. */
const EDIT_CHUNK_ROWS = 5_000;

/** The selection, fixed for one edit's transaction (dropped at its end). */
const SELECTED_ROWS = sql.identifier("mario_selection_edit_rows");

export type SelectionEditOutcome =
  | { status: "done"; selected: number; changedRowIds: string[] }
  /** The selection is not the one the user confirmed. */
  | { status: "stale"; selected: number }
  | { status: "too_many_groups" };

/** The row ids of the caller's selection, as a subquery. */
async function selectedRowIdsSql(
  pair: StagingPair,
  rounds: readonly SelectionRound[],
) {
  const columns = await listPairColumns(pair);
  const selected = compileSelection(rounds, {
    columns: filterColumnsFor(columns),
    rowId: stagingRowIdSql(),
    areaSql: stagingAreaSql,
  });
  return sql`SELECT ${stagingRowIdSql()} FROM ${stagingJoinSql(pair)} WHERE ${selected}`;
}

/**
 * One keyset page of the selected rows that are not yet assigned to a
 * target table and not yet sent, in row_id order.
 */
export async function listSelectedUnassignedRows(
  pair: StagingPair,
  input: {
    rounds: readonly SelectionRound[];
    fieldKeys: readonly string[];
    afterRowId: string | null;
    limit: number;
  },
): Promise<WorkRow[]> {
  const rowIds = await selectedRowIdsSql(pair, input.rounds);
  return listWorkRowsAfter({
    workTable: pair.enrichmentTable,
    fieldKeys: input.fieldKeys,
    afterRowId: input.afterRowId,
    limit: input.limit,
    where: sql`target_table_id IS NULL AND sent_at IS NULL AND row_id IN (${rowIds})`,
  });
}

/** One keyset page of the selected rows that may be ready: `ready` or returned. */
export async function listSelectedReadyRows(
  pair: StagingPair,
  input: {
    rounds: readonly SelectionRound[];
    fieldKeys: readonly string[];
    afterRowId: string | null;
    limit: number;
  },
): Promise<WorkRow[]> {
  const rowIds = await selectedRowIdsSql(pair, input.rounds);
  return listWorkRowsAfter({
    workTable: pair.enrichmentTable,
    fieldKeys: input.fieldKeys,
    afterRowId: input.afterRowId,
    limit: input.limit,
    where: sql`entity_status IN ('ready', 'returned') AND sent_at IS NULL AND row_id IN (${rowIds})`,
  });
}

/** How many rows the caller has selected. */
export async function countSelectedRows(
  pair: StagingPair,
  rounds: readonly SelectionRound[],
): Promise<number> {
  const rowIds = await selectedRowIdsSql(pair, rounds);
  return withWorkUow(async (tx) => {
    const counted = await tx.execute<{ total: number }>(
      sql`SELECT count(*)::int AS total FROM (${rowIds}) AS selected_rows`,
    );
    return Number(counted.rows[0]?.total ?? 0);
  });
}

/**
 * One keyset page of the selected rows, not yet sent, that are not already
 * in `targetTableId` (null: the assigned ones), in row_id order.
 */
export async function listSelectedRowsOutside(
  pair: StagingPair,
  input: {
    rounds: readonly SelectionRound[];
    fieldKeys: readonly string[];
    targetTableId: string | null;
    afterRowId: string | null;
    limit: number;
  },
): Promise<WorkRow[]> {
  const rowIds = await selectedRowIdsSql(pair, input.rounds);
  return listWorkRowsAfter({
    workTable: pair.enrichmentTable,
    fieldKeys: input.fieldKeys,
    afterRowId: input.afterRowId,
    limit: input.limit,
    where: sql`target_table_id IS DISTINCT FROM ${input.targetTableId}::text AND sent_at IS NULL AND row_id IN (${rowIds})`,
  });
}

/** The selected rows after `afterRowId`, as a query (the whole selection for null). */
function selectedAfterSql(afterRowId: string | null, upTo?: string) {
  const after = afterRowId === null ? sql`TRUE` : sql`row_id > ${afterRowId}`;
  const until = upTo === undefined ? sql`TRUE` : sql`row_id <= ${upTo}`;
  return sql`SELECT row_id FROM ${SELECTED_ROWS} WHERE ${after} AND ${until}`;
}

/** The last row id and size of the next chunk after `afterRowId`; null at the end. */
async function nextChunk(
  tx: WorkTx,
  afterRowId: string | null,
): Promise<{ upTo: string; size: number } | null> {
  const result = await tx.execute<{ up_to: string | null; size: number }>(
    sql`SELECT max(row_id) AS up_to, count(*)::int AS size
          FROM (${selectedAfterSql(afterRowId)} ORDER BY row_id LIMIT ${EDIT_CHUNK_ROWS}) AS chunk`,
  );
  const row = result.rows[0];
  return row?.up_to ? { upTo: row.up_to, size: Number(row.size) } : null;
}

/**
 * Write the patches chunk by chunk, reporting the share of rows done. Returns
 * the rows it changed (they are validated again afterwards).
 */
async function patchInChunks(
  tx: WorkTx,
  input: {
    workTable: string;
    matchKeys: readonly string[];
    stages: readonly WritableStage[];
    patches: WorkGroupPatch[];
    total: number;
    onProgress?: (share: number) => Promise<void>;
  },
): Promise<string[]> {
  const changed: string[] = [];
  let done = 0;
  let after: string | null = null;
  for (;;) {
    const chunk = await nextChunk(tx, after);
    if (!chunk) return changed;
    const rows = await patchWorkGroups(tx, {
      workTable: input.workTable,
      matchKeys: input.matchKeys,
      stages: input.stages,
      rowIds: selectedAfterSql(after, chunk.upTo),
      patches: input.patches,
    });
    changed.push(...rows);
    done += chunk.size;
    after = chunk.upTo;
    await input.onProgress?.(input.total > 0 ? done / input.total : 1);
  }
}

/**
 * One edit over every selected row, in one transaction: fix the selection
 * (it must still be the size the user confirmed), list the distinct
 * combinations of `matchKeys` among its rows, let `plan` patch each, and
 * write them in chunks, reporting the share done after each.
 */
export async function editSelectedRows(
  pair: StagingPair,
  input: {
    rounds: readonly SelectionRound[];
    expectedSelected: number;
    matchKeys: readonly string[];
    /** The stages the caller may write; other rows are left as they are. */
    stages: readonly WritableStage[];
    plan: (groups: WorkGroup[]) => WorkGroupPatch[];
    /** The share of the selection written so far (0–1). */
    onProgress?: (share: number) => Promise<void>;
  },
): Promise<SelectionEditOutcome> {
  const rowIds = await selectedRowIdsSql(pair, input.rounds);
  return withWorkUow(async (tx) => {
    // Read once: the count, the groups and every chunk see the same rows.
    await tx.execute(
      sql`CREATE TEMP TABLE ${SELECTED_ROWS} ON COMMIT DROP AS SELECT DISTINCT row_id FROM (${rowIds}) AS selected_rows`,
    );
    await tx.execute(
      sql`ALTER TABLE ${SELECTED_ROWS} ADD PRIMARY KEY (row_id)`,
    );
    const counted = await tx.execute<{ total: number }>(
      sql`SELECT count(*)::int AS total FROM ${SELECTED_ROWS}`,
    );
    const total = Number(counted.rows[0]?.total ?? 0);
    if (total !== input.expectedSelected) {
      return { status: "stale", selected: total };
    }
    const scope = {
      workTable: pair.enrichmentTable,
      rowIds: selectedAfterSql(null),
      matchKeys: input.matchKeys,
      stages: input.stages,
    };
    const groups = await listWorkGroups(tx, { ...scope, limit: MAX_GROUPS });
    if (groups.length > MAX_GROUPS) {
      return { status: "too_many_groups" };
    }
    const changedRowIds = await patchInChunks(tx, {
      workTable: pair.enrichmentTable,
      matchKeys: input.matchKeys,
      stages: input.stages,
      patches: input.plan(groups),
      total,
      onProgress: input.onProgress,
    });
    return { status: "done", selected: total, changedRowIds };
  });
}
