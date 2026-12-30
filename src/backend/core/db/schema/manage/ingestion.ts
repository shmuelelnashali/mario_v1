import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { catalogs } from "./catalogs";
import { datasets } from "./datasets";
import { users } from "./users";

/** One upload action: a single file, or every file from the same wizard/API submit. */
export const ingestionUploadBatches = pgTable(
  "ingestion_upload_batches",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    catalogId: text("catalog_id").references(() => catalogs.id, {
      onDelete: "restrict",
    }),
    fileCount: integer("file_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ingestion_upload_batches_uploaded_by_idx").on(table.uploadedBy),
    index("ingestion_upload_batches_catalog_id_idx").on(table.catalogId),
    index("ingestion_upload_batches_created_at_idx").on(table.createdAt),
  ],
);

export type IngestionColumnConfig = {
  source_name: string;
  physical_name: string;
  pg_type: string;
  nullable: boolean;
  sample_values: string[];
};

export const ingestionUploads = pgTable(
  "ingestion_uploads",
  {
    id: text("id").primaryKey(),
    originalFileName: text("original_file_name").notNull(),
    detectedFormat: text("detected_format"),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    checksumSha256: text("checksum_sha256"),
    /** Server-only absolute temp path — never return to clients. */
    tempPath: text("temp_path").notNull(),
    status: text("status").notNull().default("uploaded"),
    datasetId: text("dataset_id").references(() => datasets.id, {
      onDelete: "set null",
    }),
    catalogId: text("catalog_id").references(() => catalogs.id, {
      onDelete: "restrict",
    }),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    batchId: text("batch_id").references(() => ingestionUploadBatches.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ingestion_uploads_batch_id_idx").on(table.batchId),
    check(
      "ingestion_uploads_status_chk",
      sql`status IN ('downloading', 'download_failed', 'uploaded', 'inspected', 'configured', 'importing', 'completed', 'failed')`,
    ),
    check(
      "ingestion_uploads_format_chk",
      sql`detected_format IS NULL OR detected_format IN ('csv', 'json', 'xlsx', 'shp', 'gdb')`,
    ),
  ],
);

export const ingestionLayers = pgTable("ingestion_layers", {
  id: text("id").primaryKey(),
  uploadId: text("upload_id")
    .notNull()
    .references(() => ingestionUploads.id, { onDelete: "cascade" }),
  sourceLayerKey: text("source_layer_key").notNull(),
  displayName: text("display_name").notNull(),
  selected: boolean("selected").notNull().default(false),
  columnConfig: jsonb("column_config").$type<IngestionColumnConfig[]>(),
  rawPhysicalId: text("raw_physical_id"),
  enrichmentPhysicalId: text("enrichment_physical_id"),
  importedRows: integer("imported_rows"),
  skippedRows: integer("skipped_rows"),
  failedRows: integer("failed_rows"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
