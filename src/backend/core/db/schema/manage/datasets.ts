import {
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { catalogs } from "./catalogs";
import { users } from "./users";

/** One source column of the uploaded layer, as the raw table holds it. */
export type RawColumnSnapshot = {
  source_name: string;
  physical_name: string;
  pg_type: string;
};

/**
 * Field column of the work table, fixed when the Dataset was created. Values
 * are canonical text; the type is enforced per row by its target table.
 */
export type WorkColumnSnapshot = {
  name: string;
};

export const datasets = pgTable(
  "datasets",
  {
    id: text("id").primaryKey(),
    catalogId: text("catalog_id")
      .notNull()
      .references(() => catalogs.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    /** Written by the import, once the raw table exists. */
    rawColumns: jsonb("raw_columns")
      .$type<RawColumnSnapshot[]>()
      .notNull()
      .default([]),
    workColumns: jsonb("work_columns")
      .$type<WorkColumnSnapshot[]>()
      .notNull()
      .default([]),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("datasets_catalog_id_name_uidx").on(
      table.catalogId,
      table.name,
    ),
  ],
);
