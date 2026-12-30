import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { datasets } from "./datasets";
import { users } from "./users";

export const runs = pgTable(
  "runs",
  {
    id: text("id").primaryKey(),
    operationType: text("operation_type").notNull(),
    status: text("status").notNull().default("queued"),
    progress: integer("progress").notNull().default(0),
    stage: text("stage"),
    errorMessage: text("error_message"),
    requestBody: jsonb("request_body").notNull().default({}),
    result: jsonb("result"),
    cancelRequested: boolean("cancel_requested").notNull().default(false),
    idempotencyKey: text("idempotency_key").notNull(),
    datasetId: text("dataset_id").references(() => datasets.id, {
      onDelete: "set null",
    }),
    subjectId: text("subject_id"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("runs_created_by_idempotency_uidx").on(
      table.createdBy,
      table.idempotencyKey,
    ),
    check(
      "runs_operation_type_chk",
      sql`operation_type IN (
        'ingestion_import',
        'table_assignment',
        'column_suggestion',
        'value_suggestion',
        'column_fill',
        'selection_edit',
        'validate',
        'publish'
      )`,
    ),
    check(
      "runs_status_chk",
      sql`status IN ('queued', 'running', 'completed', 'failed', 'cancelled')`,
    ),
    check("runs_progress_chk", sql`progress >= 0 AND progress <= 100`),
  ],
);
