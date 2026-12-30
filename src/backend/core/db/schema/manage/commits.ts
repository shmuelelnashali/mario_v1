import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { catalogTables, catalogs } from "./catalogs";
import { datasets } from "./datasets";
import { runs } from "./runs";
import { users } from "./users";

/** How many rows of a Commit go to one target table. */
export type CommitTarget = { catalog_table_id: string; rows: number };

/**
 * One approval's rows on their way to the external target. The rows stay in
 * the work DB, marked with the Commit's id; this is what the publish worker
 * claims (`lease_*`) and where it reports.
 */
export const commits = pgTable(
  "commits",
  {
    id: text("id").primaryKey(),
    catalogId: text("catalog_id")
      .notNull()
      .references(() => catalogs.id, { onDelete: "restrict" }),
    /** Null once the Dataset is deleted; the Commit stays as a record. */
    datasetId: text("dataset_id").references(() => datasets.id, {
      onDelete: "set null",
    }),
    /** The work table that holds the rows, fixed at the approval. */
    workTable: text("work_table").notNull(),
    runId: text("run_id").references(() => runs.id, { onDelete: "set null" }),
    approvedBy: text("approved_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("ready"),
    targets: jsonb("targets").$type<CommitTarget[]>().notNull(),
    totalRows: integer("total_rows").notNull(),
    publishedRows: integer("published_rows").notNull().default(0),
    failedRows: integer("failed_rows").notNull().default(0),
    errorMessage: text("error_message"),
    attempts: integer("attempts").notNull().default(0),
    /** Not claimed before this time: the wait between attempts. */
    availableAt: timestamp("available_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    leaseHolder: text("lease_holder"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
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
    index("commits_dataset_id_idx").on(table.datasetId, table.createdAt),
    index("commits_open_idx")
      .on(table.availableAt)
      .where(sql`status IN ('ready', 'running')`),
    check(
      "commits_status_chk",
      sql`status IN ('ready', 'running', 'completed', 'failed', 'cancelled')`,
    ),
  ],
);

/**
 * Who may touch a target table in the external database right now: a Commit
 * writing rows, or a schema change. One at a time; an expired lease is free.
 */
export const catalogTableLeases = pgTable(
  "catalog_table_leases",
  {
    catalogTableId: text("catalog_table_id")
      .primaryKey()
      .references(() => catalogTables.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    holder: text("holder").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  () => [
    check("catalog_table_leases_kind_chk", sql`kind IN ('commit', 'schema')`),
  ],
);

/**
 * Feature classes accepted for writing, with the structure they had then. A
 * Commit compares the live structure to it and stops on any difference.
 */
export const sdeFeatureClasses = pgTable(
  "sde_feature_classes",
  {
    catalogTableId: text("catalog_table_id")
      .notNull()
      .references(() => catalogTables.id, { onDelete: "cascade" }),
    owner: text("owner").notNull(),
    tableName: text("table_name").notNull(),
    structure: jsonb("structure").$type<Record<string, unknown>>().notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "sde_feature_classes_pk",
      columns: [table.catalogTableId, table.owner, table.tableName],
    }),
  ],
);
