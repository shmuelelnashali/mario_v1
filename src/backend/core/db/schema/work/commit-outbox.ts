import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Commits as the approval recorded them, in the transaction that marked the
 * rows. The rows and the Commit live in two databases, so the Commit is first
 * written here, beside its rows, and copied to manage afterwards (`relayed_at`):
 * an approval can neither lose its Commit nor leave one without rows. No
 * foreign keys: the ids name manage rows.
 */
export const commitOutbox = pgTable(
  "commit_outbox",
  {
    commitId: text("commit_id").primaryKey(),
    idempotencyKey: text("idempotency_key").notNull(),
    approvedBy: text("approved_by").notNull(),
    catalogId: text("catalog_id").notNull(),
    datasetId: text("dataset_id").notNull(),
    workTable: text("work_table").notNull(),
    targets: jsonb("targets")
      .$type<{ catalog_table_id: string; rows: number }[]>()
      .notNull(),
    totalRows: integer("total_rows").notNull(),
    /** What the approval answered, given again to a repeated request. */
    response: jsonb("response").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    relayedAt: timestamp("relayed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("commit_outbox_idempotency_uidx").on(
      table.approvedBy,
      table.idempotencyKey,
    ),
    index("commit_outbox_waiting_idx")
      .on(table.createdAt)
      .where(sql`relayed_at IS NULL`),
  ],
);
