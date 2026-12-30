import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { withWorkUow } from "@/core/db/uow";
import { getWorkDb } from "@/core/db/work";
import { textOrNull } from "@/core/text";

import { quoteIdent } from "./identifiers";
import { queryWorkReadOnly } from "./query";
import { stageSql, type WritableStage } from "./work-stage";

/** Validated, quoted identifier as an SQL fragment (allowlist in quoteIdent). */
export function ident(name: string): SQL {
  return sql.raw(quoteIdent(name));
}

export function joinSql(parts: SQL[], separator: string): SQL {
  return sql.join(parts, sql.raw(separator));
}

export type WorkRow = {
  row_id: string;
  mario_id: string;
  ref_id: string | null;
  target_table_id: string | null;
  instance_no: number;
  row_version: number;
  row_notes: Record<string, unknown>;
  sent_at: string | null;
  approved_at: string | null;
  fields: Record<string, string | null>;
};

function asNotes(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

const SYSTEM_COLUMNS =
  "row_id, mario_id::text AS mario_id, ref_id, target_table_id, instance_no, row_version, row_notes, sent_at, approved_at";

export function selectWorkRowsSql(
  workTable: string,
  fieldKeys: readonly string[],
): SQL {
  const cols = [sql.raw(SYSTEM_COLUMNS), ...fieldKeys.map(ident)];
  return sql`SELECT ${joinSql(cols, ", ")} FROM ${ident(workTable)}`;
}

export function toWorkRow(
  row: Record<string, unknown>,
  fieldKeys: readonly string[],
): WorkRow {
  const fields: Record<string, string | null> = {};
  for (const key of fieldKeys) {
    fields[key] = textOrNull(row[key]);
  }
  return {
    row_id: textOrNull(row.row_id) ?? "",
    mario_id: textOrNull(row.mario_id) ?? "",
    ref_id: textOrNull(row.ref_id),
    target_table_id: textOrNull(row.target_table_id),
    instance_no: Number(row.instance_no ?? 0),
    row_version: Number(row.row_version ?? 1),
    row_notes: asNotes(row.row_notes),
    sent_at: textOrNull(row.sent_at),
    approved_at: textOrNull(row.approved_at),
    fields,
  };
}

export async function listWorkRowsByIds(input: {
  workTable: string;
  fieldKeys: readonly string[];
  rowIds: readonly string[];
}): Promise<WorkRow[]> {
  if (input.rowIds.length === 0) return [];
  const rows = await queryWorkReadOnly(
    sql`${selectWorkRowsSql(input.workTable, input.fieldKeys)}
        WHERE row_id = ANY(${sql.param([...input.rowIds])}) ORDER BY row_id`,
  );
  return rows.map((row) => toWorkRow(row, input.fieldKeys));
}

/** One keyset page of the work table in row_id order. */
export async function listWorkRowsAfter(input: {
  workTable: string;
  fieldKeys: readonly string[];
  afterRowId: string | null;
  limit: number;
  /** Only rows that also meet this condition (on the unaliased work table). */
  where?: SQL;
}): Promise<WorkRow[]> {
  const conditions: SQL[] = [];
  if (input.afterRowId !== null) {
    conditions.push(sql`row_id > ${input.afterRowId}`);
  }
  if (input.where) conditions.push(sql`(${input.where})`);
  const bound =
    conditions.length === 0
      ? sql``
      : sql`WHERE ${joinSql(conditions, " AND ")}`;
  const rows = await queryWorkReadOnly(
    sql`${selectWorkRowsSql(input.workTable, input.fieldKeys)}
        ${bound} ORDER BY row_id LIMIT ${input.limit}`,
  );
  return rows.map((row) => toWorkRow(row, input.fieldKeys));
}

export type WorkRowUpdate = {
  rowId: string;
  patch?: Record<string, string | null>;
  targetTableId?: string | null;
  clearTarget?: boolean;
  rowNotes?: Record<string, unknown>;
  /** When set, the row is left untouched if it was changed concurrently. */
  expectedRowVersion?: number;
  /** The stage the row must still be in; a draft unless said otherwise. */
  stage?: WritableStage;
};

function updateWorkRowSql(workTable: string, input: WorkRowUpdate): SQL {
  const sets: SQL[] = Object.entries(input.patch ?? {}).map(
    ([key, value]) => sql`${ident(key)} = ${value}`,
  );
  if (input.clearTarget) {
    sets.push(sql`target_table_id = NULL`);
  } else if (input.targetTableId !== undefined) {
    sets.push(sql`target_table_id = ${input.targetTableId}`);
  }
  if (input.rowNotes) {
    sets.push(sql`row_notes = ${JSON.stringify(input.rowNotes)}::jsonb`);
  }
  sets.push(sql`row_version = row_version + 1`);

  // The stage is checked again here, against an edit that read the row before
  // it was sent, approved or returned.
  const where: SQL[] = [
    sql`row_id = ${input.rowId}`,
    stageSql([input.stage ?? "draft"]),
  ];
  if (input.expectedRowVersion !== undefined) {
    where.push(sql`row_version = ${input.expectedRowVersion}`);
  }
  return sql`UPDATE ${ident(workTable)} SET ${joinSql(sets, ", ")}
      WHERE ${joinSql(where, " AND ")}
      RETURNING row_version`;
}

export async function updateWorkRow(
  input: WorkRowUpdate & { workTable: string },
): Promise<{ row_version: number }> {
  const result = await getWorkDb().execute<{ row_version: number }>(
    updateWorkRowSql(input.workTable, input),
  );
  const next = result.rows[0]?.row_version;
  if (next == null) {
    throw new Error(
      input.expectedRowVersion !== undefined
        ? "WORK_ROW_VERSION_CONFLICT"
        : "WORK_ROW_NOT_FOUND",
    );
  }
  return { row_version: Number(next) };
}

/**
 * Apply one batch in a single transaction. Returns the ids actually written:
 * a row that changed or disappeared since it was read is left out.
 */
export async function updateWorkRows(input: {
  workTable: string;
  updates: readonly WorkRowUpdate[];
}): Promise<Set<string>> {
  const applied = new Set<string>();
  if (input.updates.length === 0) return applied;
  await withWorkUow(async (tx) => {
    for (const update of input.updates) {
      const result = await tx.execute(
        updateWorkRowSql(input.workTable, update),
      );
      if (result.rows.length > 0) applied.add(update.rowId);
    }
  });
  return applied;
}

/** One row's new value for a single work column. */
export type WorkColumnValue = {
  rowId: string;
  value: string | null;
  /** The row is left untouched if its version moved since it was read. */
  expectedRowVersion: number;
  /** Replaces the row's notes; null keeps them. */
  rowNotes: Record<string, unknown> | null;
};

/**
 * Set one work column on many rows in a single statement (one round trip per
 * batch, not per row). Returns the ids actually written.
 */
export async function setWorkColumnValues(input: {
  workTable: string;
  column: string;
  values: readonly WorkColumnValue[];
}): Promise<Set<string>> {
  if (input.values.length === 0) return new Set();
  const ids = input.values.map((v) => v.rowId);
  const values = input.values.map((v) => v.value);
  const versions = input.values.map((v) => v.expectedRowVersion);
  const notes = input.values.map((v) =>
    v.rowNotes === null ? null : JSON.stringify(v.rowNotes),
  );
  const result = await getWorkDb().execute<{ row_id: string }>(
    sql`UPDATE ${ident(input.workTable)} AS t
        SET ${ident(input.column)} = v.value,
            row_notes = COALESCE(v.notes::jsonb, t.row_notes),
            row_version = t.row_version + 1
        FROM unnest(
          ${sql.param(ids)}::text[],
          ${sql.param(values)}::text[],
          ${sql.param(versions)}::int[],
          ${sql.param(notes)}::text[]
        ) AS v(row_id, value, expected, notes)
        WHERE t.row_id = v.row_id AND t.row_version = v.expected
          AND t.sent_at IS NULL
        RETURNING t.row_id`,
  );
  return new Set(result.rows.map((row) => String(row.row_id)));
}

/**
 * Store the computed status of these rows. It is derived from the row, not an
 * edit of it, so row_version stays: an edit that follows must not conflict.
 * A sent row keeps its status: only the approval moves it.
 */
export async function setEntityStatus(input: {
  workTable: string;
  status: string;
  rowIds: readonly string[];
}): Promise<void> {
  await getWorkDb().execute(
    sql`UPDATE ${ident(input.workTable)} SET entity_status = ${input.status}
        WHERE row_id = ANY(${sql.param([...input.rowIds])})
          AND sent_at IS NULL
          AND entity_status <> ${input.status}`,
  );
}

export async function deleteWorkRow(input: {
  workTable: string;
  rowId: string;
}): Promise<void> {
  await getWorkDb().execute(
    sql`DELETE FROM ${ident(input.workTable)}
        WHERE row_id = ${input.rowId} AND sent_at IS NULL`,
  );
}
