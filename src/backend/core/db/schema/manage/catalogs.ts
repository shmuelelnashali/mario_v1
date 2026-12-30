import { sql } from "drizzle-orm";
import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const catalogs = pgTable(
  "catalogs",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    alias: text("alias").notNull(),
    displayName: text("display_name").notNull(),
    description: text("description"),
    isActive: boolean("is_active").notNull().default(true),
    rowVersion: integer("row_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // Active keys only — archived catalogs may free a key for reuse.
    uniqueIndex("catalogs_key_active_uidx")
      .on(table.key)
      .where(sql`${table.isActive} = true`),
  ],
);

export const catalogTables = pgTable(
  "catalog_tables",
  {
    id: text("id").primaryKey(),
    catalogId: text("catalog_id")
      .notNull()
      .references(() => catalogs.id, { onDelete: "restrict" }),
    key: text("key").notNull(),
    alias: text("alias").notNull(),
    displayName: text("display_name").notNull(),
    description: text("description"),
    // Plain text by decision (no encryption yet).
    sdeOwner: text("sde_owner").notNull().default(""),
    sdePassword: text("sde_password").notNull().default(""),
    isActive: boolean("is_active").notNull().default(true),
    rowVersion: integer("row_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // Composite unique for FKs from table_fields / table_routes / etc.
    uniqueIndex("catalog_tables_id_catalog_id_uidx").on(
      table.id,
      table.catalogId,
    ),
    uniqueIndex("catalog_tables_catalog_id_key_active_uidx")
      .on(table.catalogId, table.key)
      .where(sql`${table.isActive} = true`),
  ],
);
