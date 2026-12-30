import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { catalogTables } from "./catalogs";

/**
 * Routes a work row to one target table. The first active route (by rank)
 * whose conditions match wins; empty conditions match every row.
 */
export const tableRoutes = pgTable(
  "table_routes",
  {
    id: text("id").primaryKey(),
    catalogId: text("catalog_id").notNull(),
    catalogTableId: text("catalog_table_id").notNull(),
    name: text("name"),
    description: text("description"),
    conditions: jsonb("conditions").notNull().default([]),
    rank: integer("rank").notNull().default(0),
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
    foreignKey({
      columns: [table.catalogTableId, table.catalogId],
      foreignColumns: [catalogTables.id, catalogTables.catalogId],
      name: "table_routes_table_fk",
    }).onDelete("restrict"),
    index("table_routes_catalog_rank_idx").on(table.catalogId, table.rank),
    check("table_routes_rank_chk", sql`${table.rank} >= 0`),
    check(
      "table_routes_conditions_chk",
      sql`jsonb_typeof(${table.conditions}) = 'array'`,
    ),
  ],
);
