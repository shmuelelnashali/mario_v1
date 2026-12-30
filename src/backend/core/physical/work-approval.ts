import "server-only";

import { sql } from "drizzle-orm";

import type { WorkTx } from "@/core/db/uow";
import { getWorkDb } from "@/core/db/work";

import { queryWorkReadOnly } from "./query";
import { ident, joinSql, toWorkRow, type WorkRow } from "./work-rows";

/** Sending work rows to the team lead's approval, and approving them. */

/** A row as it was read when it was found full. */
type CheckedRow = Pick<WorkRow, "row_id" | "row_version">;

/**
 * Mark rows as sent; from here no edit may write them. A row that was sent
 * or edited since it was read is left out. Returns how many were sent.
 */
export async function sendWorkRows(input: {
  workTable: string;
  rows: readonly CheckedRow[];
  sentBy: string;
}): Promise<number> {
  if (input.rows.length === 0) return 0;
  const result = await getWorkDb().execute(
    sql`UPDATE ${ident(input.workTable)} AS t
        SET sent_by = ${input.sentBy}, sent_at = now(), entity_status = 'sent',
            approval_note = NULL,
            row_version = t.row_version + 1
        FROM unnest(
          ${sql.param(input.rows.map((row) => row.row_id))}::text[],
          ${sql.param(input.rows.map((row) => row.row_version))}::int[]
        ) AS v(row_id, expected)
        WHERE t.row_id = v.row_id AND t.row_version = v.expected
          AND t.sent_at IS NULL AND t.target_table_id IS NOT NULL
        RETURNING t.row_id`,
  );
  return result.rows.length;
}

/**
 * Take sent rows back to the editor before they were approved. Returns their
 * ids; the caller recomputes their status.
 */
export async function withdrawWorkRows(input: {
  workTable: string;
  rowIds: readonly string[];
}): Promise<string[]> {
  const result = await getWorkDb().execute<{ row_id: string }>(
    sql`UPDATE ${ident(input.workTable)}
        SET sent_by = NULL, sent_at = NULL, entity_status = 'tagged',
            row_version = row_version + 1
        WHERE row_id = ANY(${sql.param([...input.rowIds])})
          AND sent_at IS NOT NULL AND approved_at IS NULL
        RETURNING row_id`,
  );
  return result.rows.map((row) => row.row_id);
}

/**
 * Undo an approval: the rows wait for approval again, out of their Commit. A
 * row whose write to the external target began stays approved. Returns how many.
 */
export async function reopenWorkRows(input: {
  workTable: string;
  rowIds: readonly string[];
}): Promise<number> {
  const result = await getWorkDb().execute(
    sql`UPDATE ${ident(input.workTable)}
        SET approved_by = NULL, approved_at = NULL, entity_status = 'sent',
            commit_id = NULL, publish_error = NULL,
            row_version = row_version + 1
        WHERE row_id = ANY(${sql.param([...input.rowIds])})
          AND approved_at IS NOT NULL
          AND published_at IS NULL AND publish_started_at IS NULL
        RETURNING row_id`,
  );
  return result.rows.length;
}

/**
 * Approve rows that wait for approval, into a Commit. A row edited since it
 * was read is left out. Returns the target table of each approved row.
 */
export async function approveWorkRows(
  input: {
    workTable: string;
    rows: readonly CheckedRow[];
    approvedBy: string;
    commitId: string;
  },
  tx: WorkTx,
): Promise<string[]> {
  if (input.rows.length === 0) return [];
  const result = await tx.execute<{ target_table_id: string }>(
    sql`UPDATE ${ident(input.workTable)} AS t
        SET approved_by = ${input.approvedBy}, approved_at = now(),
            entity_status = 'approved', commit_id = ${input.commitId},
            row_version = t.row_version + 1
        FROM unnest(
          ${sql.param(input.rows.map((row) => row.row_id))}::text[],
          ${sql.param(input.rows.map((row) => row.row_version))}::int[]
        ) AS v(row_id, expected)
        WHERE t.row_id = v.row_id AND t.row_version = v.expected
          AND t.sent_at IS NOT NULL AND t.approved_at IS NULL
          AND t.target_table_id IS NOT NULL
        RETURNING t.target_table_id`,
  );
  return result.rows.map((row) => row.target_table_id);
}

/**
 * Send rows that wait for approval back to the editor: they open for editing
 * again, with the note saying what to fix. Returns how many went back.
 */
export async function returnWorkRows(input: {
  workTable: string;
  rowIds: readonly string[];
  note: string;
}): Promise<number> {
  const result = await getWorkDb().execute(
    sql`UPDATE ${ident(input.workTable)}
        SET sent_by = NULL, sent_at = NULL, approval_note = ${input.note},
            entity_status = 'returned', row_version = row_version + 1
        WHERE row_id = ANY(${sql.param([...input.rowIds])})
          AND sent_at IS NOT NULL AND approved_at IS NULL
        RETURNING row_id`,
  );
  return result.rows.length;
}

export type SentWorkRow = WorkRow & { sent_by: string | null };

/** The rows that wait for approval, first sent first, and how many there are. */
export async function listSentWorkRows(input: {
  workTable: string;
  fieldKeys: readonly string[];
  limit: number;
}): Promise<{ total: number; rows: SentWorkRow[] }> {
  const columns = [
    sql`row_id, mario_id::text AS mario_id, target_table_id, instance_no, row_version, sent_by, sent_at::text AS sent_at`,
    sql`count(*) OVER ()::int AS mario_total`,
    ...input.fieldKeys.map(ident),
  ];
  const rows = await queryWorkReadOnly(
    sql`SELECT ${joinSql(columns, ", ")} FROM ${ident(input.workTable)} AS t
        WHERE t.sent_at IS NOT NULL AND t.approved_at IS NULL
        ORDER BY t.sent_at, t.row_id LIMIT ${input.limit}`,
  );
  return {
    total: Number(rows[0]?.mario_total ?? 0),
    rows: rows.map((row) => ({
      ...toWorkRow(row, input.fieldKeys),
      sent_by: typeof row.sent_by === "string" ? row.sent_by : null,
    })),
  };
}
