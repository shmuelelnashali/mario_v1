import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { catalogs } from "./catalogs";
import { users } from "./users";

export const fieldDefinitions = pgTable(
  "field_definitions",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    labelHe: text("label_he").notNull(),
    description: text("description"),
    notes: text("notes"),
    status: text("status").notNull().default("proposed"),
    rejectionReason: text("rejection_reason"),
    proposedBy: text("proposed_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    proposedForCatalogId: text("proposed_for_catalog_id").references(
      () => catalogs.id,
      {
        onDelete: "restrict",
      },
    ),
    decidedBy: text("decided_by").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    isSystem: boolean("is_system").notNull().default(false),
    rowVersion: integer("row_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("field_definitions_key_uidx").on(table.key),
    check(
      "field_definitions_status_chk",
      sql`${table.status} IN ('proposed', 'approved', 'rejected', 'retired')`,
    ),
    check(
      "field_definitions_key_format_chk",
      sql`${table.key} ~ '^[a-z][a-z0-9_]{0,62}$'`,
    ),
  ],
);
