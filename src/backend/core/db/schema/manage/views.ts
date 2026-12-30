import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { catalogs } from "./catalogs";
import { users } from "./users";

/** Version-group identity for one catalog VIEW query. */
export const catalogViews = pgTable(
  "catalog_views",
  {
    id: text("id").primaryKey(),
    catalogId: text("catalog_id").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.catalogId],
      foreignColumns: [catalogs.id],
      name: "catalog_views_catalog_fk",
    }).onDelete("restrict"),
    uniqueIndex("catalog_views_catalog_name_uidx").on(
      table.catalogId,
      table.name,
    ),
    uniqueIndex("catalog_views_id_catalog_id_uidx").on(
      table.id,
      table.catalogId,
    ),
    check(
      "catalog_views_name_chk",
      sql`${table.name} ~ '^[A-Z][A-Z0-9_]*_VIEW$'`,
    ),
  ],
);

export type CatalogViewFieldRef = {
  field_key: string;
  sort_order: number;
};

export type CatalogViewSourceColumn = {
  table_id: string;
  field_key: string;
  physical_name: string;
};

/**
 * Immutable query snapshot. Saving always inserts a new row.
 * entity_status stays null until the SDE VIEW object can be created or replaced.
 * stream_status stays null until streaming to the other system is opened.
 */
export const catalogViewVersions = pgTable(
  "catalog_view_versions",
  {
    id: text("id").primaryKey(),
    viewId: text("view_id").notNull(),
    catalogId: text("catalog_id").notNull(),
    versionNumber: integer("version_number").notNull(),
    alias: text("alias").notNull(),
    description: text("description"),
    sqlText: text("sql_text").notNull(),
    geometryFieldKey: text("geometry_field_key").notNull(),
    tableIds: jsonb("table_ids").$type<string[]>().notNull().default([]),
    fields: jsonb("fields")
      .$type<CatalogViewFieldRef[]>()
      .notNull()
      .default([]),
    // Kept for the missing-column analysis that waits for the SDE connection.
    sourceColumns: jsonb("source_columns")
      .$type<CatalogViewSourceColumn[]>()
      .notNull()
      .default([]),
    entityStatus: text("entity_status"),
    streamStatus: text("stream_status"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: text("created_by"),
  },
  (table) => [
    foreignKey({
      columns: [table.viewId, table.catalogId],
      foreignColumns: [catalogViews.id, catalogViews.catalogId],
      name: "catalog_view_versions_view_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.createdBy],
      foreignColumns: [users.id],
      name: "catalog_view_versions_created_by_fk",
    }).onDelete("set null"),
    uniqueIndex("catalog_view_versions_view_number_uidx").on(
      table.viewId,
      table.versionNumber,
    ),
    index("catalog_view_versions_catalog_idx").on(
      table.catalogId,
      table.viewId,
      table.versionNumber,
    ),
    check("catalog_view_versions_number_chk", sql`${table.versionNumber} >= 1`),
    check(
      "catalog_view_versions_entity_status_chk",
      sql`${table.entityStatus} IS NULL OR ${table.entityStatus} IN ('created', 'processing', 'overwritten', 'failed')`,
    ),
    check(
      "catalog_view_versions_stream_status_chk",
      sql`${table.streamStatus} IS NULL OR ${table.streamStatus} IN ('sent', 'streaming', 'success', 'failed')`,
    ),
  ],
);
