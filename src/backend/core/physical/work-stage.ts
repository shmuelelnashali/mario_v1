import "server-only";

import { sql, type SQL } from "drizzle-orm";

/**
 * Where a work row stands on its way to approval, which decides who may write
 * it: a draft is the editor's, a sent row the team lead's, an approved row
 * nobody's.
 */
export type WritableStage = "draft" | "sent";
type RowStage = WritableStage | "approved";

export function rowStageOf(row: {
  sent_at: string | null;
  approved_at: string | null;
}): RowStage {
  if (row.approved_at) return "approved";
  return row.sent_at ? "sent" : "draft";
}

/** The rows of these stages; `table` is the alias of the work table, if any. */
export function stageSql(
  stages: readonly WritableStage[],
  table?: string,
): SQL {
  const column = (name: string) =>
    table
      ? sql`${sql.identifier(table)}.${sql.identifier(name)}`
      : sql`${sql.identifier(name)}`;
  const conditions = {
    draft: sql`${column("sent_at")} IS NULL`,
    sent: sql`(${column("sent_at")} IS NOT NULL AND ${column("approved_at")} IS NULL)`,
  };
  if (stages.length === 0) return sql`false`;
  return sql`(${sql.join(
    stages.map((stage) => conditions[stage]),
    sql` OR `,
  )})`;
}
