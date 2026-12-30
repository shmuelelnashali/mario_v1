import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { withWorkUow, type WorkTx } from "@/core/db/uow";

import {
  ident,
  joinSql,
  selectWorkRowsSql,
  toWorkRow,
  type WorkRow,
} from "./work-rows";

type ColumnOverride = { fieldKey: string; value: string };

/** What the caller decided to do with the source row, read under lock. */
export type DuplicatePlan<Skip extends string> =
  | { kind: "skip"; reason: Skip }
  | {
      kind: "copy";
      identityFieldKey: string | null;
      /** The copy gets this value; an existing sibling with it blocks the copy. */
      uniqueOverride?: ColumnOverride;
    };

export type DuplicateOutcome<Skip extends string> =
  "created" | "missing" | "already_exists" | Skip;

/** System columns of a duplicated row; field columns are copied separately. */
function systemColumnValues(
  workTable: string,
  source: WorkRow,
  nextInstance: number,
): Map<string, SQL> {
  return new Map<string, SQL>([
    ["mario_id", sql`${source.mario_id}`],
    ["ref_id", sql`${source.ref_id}`],
    ["target_table_id", sql`${source.target_table_id}`],
    ["instance_no", sql`${nextInstance}`],
    ["row_notes", sql`${JSON.stringify({})}::jsonb`],
    // The copy carries the same values, so it is exactly as far along.
    [
      "entity_status",
      sql`(SELECT entity_status FROM ${ident(workTable)} WHERE row_id = ${source.row_id})`,
    ],
  ]);
}

/** Value of one work column in the copy created by a duplicate. */
function duplicateColumnValue(input: {
  col: string;
  source: WorkRow;
  system: Map<string, SQL>;
  identityFieldKey: string | null;
  override?: ColumnOverride;
}): SQL {
  const { col, source, system, identityFieldKey, override } = input;
  if (col === identityFieldKey && source.target_table_id) {
    return sql`gen_random_uuid()::text`;
  }
  const systemValue = system.get(col);
  if (systemValue) return systemValue;
  if (override?.fieldKey === col) return sql`${override.value}`;
  return sql`${source.fields[col] ?? null}`;
}

/**
 * Lock every instance of the source row's raw row, so concurrent duplicates
 * queue up and each sees the instance numbers the previous one committed.
 */
async function lockSiblings(
  tx: WorkTx,
  workTable: string,
  rowId: string,
): Promise<void> {
  await tx.execute(
    sql`SELECT row_id FROM ${ident(workTable)}
        WHERE mario_id =
          (SELECT mario_id FROM ${ident(workTable)} WHERE row_id = ${rowId})
        ORDER BY row_id FOR UPDATE`,
  );
}

async function hasSibling(
  tx: WorkTx,
  input: { workTable: string; marioId: string; override: ColumnOverride },
): Promise<boolean> {
  const result = await tx.execute(
    sql`SELECT 1 FROM ${ident(input.workTable)}
        WHERE mario_id = ${input.marioId}
          AND ${ident(input.override.fieldKey)} = ${input.override.value}
        LIMIT 1`,
  );
  return result.rows.length > 0;
}

async function insertCopy(
  tx: WorkTx,
  input: {
    workTable: string;
    fieldKeys: readonly string[];
    source: WorkRow;
    identityFieldKey: string | null;
    override?: ColumnOverride;
  },
): Promise<string> {
  const next = await tx.execute<{ next_no: number }>(
    sql`SELECT COALESCE(MAX(instance_no), 0)::int + 1 AS next_no
        FROM ${ident(input.workTable)}
        WHERE mario_id = ${input.source.mario_id}`,
  );
  const cols = [
    "mario_id",
    "ref_id",
    "target_table_id",
    "instance_no",
    "row_notes",
    "entity_status",
    ...input.fieldKeys,
  ];
  const system = systemColumnValues(
    input.workTable,
    input.source,
    Number(next.rows[0]?.next_no ?? 1),
  );
  const values = cols.map((col) =>
    duplicateColumnValue({
      col,
      source: input.source,
      system,
      identityFieldKey: input.identityFieldKey,
      override: input.override,
    }),
  );
  const inserted = await tx.execute<{ row_id: string }>(
    sql`INSERT INTO ${ident(input.workTable)} (${joinSql(cols.map(ident), ", ")})
        VALUES (${joinSql(values, ", ")})
        RETURNING row_id`,
  );
  return String(inserted.rows[0]?.row_id ?? "");
}

/** Copy one work row as the next instance of its raw row, atomically. */
export async function duplicateWorkRow<Skip extends string>(input: {
  workTable: string;
  fieldKeys: readonly string[];
  rowId: string;
  plan: (source: WorkRow) => DuplicatePlan<Skip>;
  /** Receives the new row's id when a copy is created. */
  onCreated?: (rowId: string) => void;
}): Promise<DuplicateOutcome<Skip>> {
  const { workTable, fieldKeys, rowId } = input;
  return withWorkUow(async (tx): Promise<DuplicateOutcome<Skip>> => {
    await lockSiblings(tx, workTable, rowId);
    const found = await tx.execute(
      sql`${selectWorkRowsSql(workTable, fieldKeys)} WHERE row_id = ${rowId}`,
    );
    const record = found.rows[0];
    if (!record) return "missing";
    const source = toWorkRow(record, fieldKeys);
    const plan = input.plan(source);
    if (plan.kind === "skip") return plan.reason;
    const override = plan.uniqueOverride;
    if (
      override &&
      (await hasSibling(tx, {
        workTable,
        marioId: source.mario_id,
        override,
      }))
    ) {
      return "already_exists";
    }
    const copyId = await insertCopy(tx, {
      workTable,
      fieldKeys,
      source,
      identityFieldKey: plan.identityFieldKey,
      override,
    });
    input.onCreated?.(copyId);
    return "created";
  });
}
