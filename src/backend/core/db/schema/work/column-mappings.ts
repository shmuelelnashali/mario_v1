import { sql } from "drizzle-orm";
import {
  check,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * A Dataset's column mapping, per target table: which raw column fills an
 * enrichment column, and how. Written by a column fill; read again whenever
 * a row joins the table, so the row gets the same values the fill gave the
 * rows that were in it already (and one that was not yet assigned gets them
 * once it is).
 *
 * In the work DB, beside the rows it fills. No foreign keys across the two
 * databases: `dataset_id` and `catalog_table_id` name manage rows, and
 * deleting a Dataset deletes its mappings explicitly (uploads' delete-dataset).
 */
export const datasetColumnMappings = pgTable(
  "dataset_column_mappings",
  {
    datasetId: text("dataset_id").notNull(),
    catalogTableId: text("catalog_table_id").notNull(),
    /** The enrichment column (work column name). */
    fieldKey: text("field_key").notNull(),
    /** The raw column copied from (its grid column id). */
    rawColumn: text("raw_column").notNull(),
    /** "only_empty" or "overwrite", as the fill was run. */
    writeMode: text("write_mode").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.datasetId, table.catalogTableId, table.fieldKey],
    }),
    check(
      "dataset_column_mappings_write_mode_chk",
      sql`${table.writeMode} IN ('only_empty', 'overwrite')`,
    ),
  ],
);
