import { sql } from "drizzle-orm";
import {
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Global library of reusable rules: checks (`required` / `range` / `regex` /
 * `length` / `forbidden` / `unique` / `transform`) and fills that run a transform. Per-field details (conditions,
 * params, rank, severity, write mode) live on `field_rules`.
 */
export const rules = pgTable(
  "rules",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description"),
    action: text("action").notNull(),
    type: text("type").notNull(),
    transformKey: text("transform_key"),
    defaultParams: jsonb("default_params").notNull().default({}),
    applicableTypes: text("applicable_types").array().notNull().default([]),
    rowVersion: integer("row_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("rules_name_uidx").on(table.name),
    // Target of the composite FK from field_rules: a link keeps the rule's action.
    uniqueIndex("rules_id_action_uidx").on(table.id, table.action),
    // One shared "required" rule; severity is chosen on the link.
    uniqueIndex("rules_required_uidx")
      .on(table.type)
      .where(sql`${table.type} = 'required'`),
    check("rules_action_chk", sql`${table.action} IN ('fill', 'check')`),
    check(
      "rules_type_chk",
      sql`${table.type} IN ('transform', 'required', 'range', 'regex', 'length', 'forbidden', 'unique')`,
    ),
    // A library fill is always a transform; other fill sources are defined on the link.
    check(
      "rules_fill_transform_chk",
      sql`${table.action} = 'check' OR ${table.type} = 'transform'`,
    ),
    check(
      "rules_transform_key_chk",
      sql`(${table.type} = 'transform') = (${table.transformKey} IS NOT NULL)`,
    ),
    check(
      "rules_default_params_chk",
      sql`jsonb_typeof(${table.defaultParams}) = 'object'`,
    ),
  ],
);
