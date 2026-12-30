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

import { catalogs } from "./catalogs";
import { rules } from "./rule-library";
import { tableFields } from "./table-fields";

/**
 * A rule applied to one table field: a fill or a check. Fill sources that are
 * always per-field (`fixed`, `list_value`, `field`, `raw_field`, `bool`) are
 * defined here without a library rule.
 */
export const fieldRules = pgTable(
  "field_rules",
  {
    id: text("id").primaryKey(),
    catalogId: text("catalog_id").notNull(),
    tableFieldId: text("table_field_id").notNull(),
    action: text("action").notNull(),
    ruleId: text("rule_id"),
    sourceKind: text("source_kind"),
    params: jsonb("params").notNull().default({}),
    conditions: jsonb("conditions").notNull().default([]),
    rank: integer("rank").notNull().default(0),
    writeMode: text("write_mode"),
    severity: text("severity"),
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
      columns: [table.catalogId],
      foreignColumns: [catalogs.id],
      name: "field_rules_catalog_fk",
    }).onDelete("restrict"),
    // The field must belong to the same catalog as the link.
    foreignKey({
      columns: [table.tableFieldId, table.catalogId],
      foreignColumns: [tableFields.id, tableFields.catalogId],
      name: "field_rules_field_fk",
    }).onDelete("cascade"),
    // A check links only to a check rule and a fill only to a fill rule.
    // MATCH SIMPLE: not enforced while rule_id is null (inline fill sources).
    foreignKey({
      columns: [table.ruleId, table.action],
      foreignColumns: [rules.id, rules.action],
      name: "field_rules_rule_fk",
    }).onDelete("restrict"),
    index("field_rules_catalog_action_idx").on(table.catalogId, table.action),
    index("field_rules_field_action_rank_idx").on(
      table.tableFieldId,
      table.action,
      table.rank,
    ),
    index("field_rules_rule_idx").on(table.ruleId),
    check("field_rules_action_chk", sql`${table.action} IN ('fill', 'check')`),
    check(
      "field_rules_source_kind_chk",
      sql`${table.sourceKind} IS NULL OR ${table.sourceKind} IN ('rule', 'fixed', 'list_value', 'field', 'raw_field', 'bool')`,
    ),
    check(
      "field_rules_write_mode_chk",
      sql`${table.writeMode} IS NULL OR ${table.writeMode} IN ('only_empty', 'overwrite')`,
    ),
    check(
      "field_rules_severity_chk",
      sql`${table.severity} IS NULL OR ${table.severity} IN ('error', 'warning')`,
    ),
    check(
      "field_rules_check_shape_chk",
      sql`${table.action} <> 'check' OR (${table.ruleId} IS NOT NULL AND ${table.severity} IS NOT NULL AND ${table.writeMode} IS NULL AND ${table.sourceKind} IS NULL)`,
    ),
    check(
      "field_rules_fill_shape_chk",
      sql`${table.action} <> 'fill' OR (${table.sourceKind} IS NOT NULL AND ${table.writeMode} IS NOT NULL AND ${table.severity} IS NULL)`,
    ),
    check(
      "field_rules_fill_rule_chk",
      sql`${table.action} <> 'fill' OR ((${table.sourceKind} = 'rule') = (${table.ruleId} IS NOT NULL))`,
    ),
    // A boolean output always overwrites.
    check(
      "field_rules_bool_overwrite_chk",
      sql`${table.sourceKind} IS DISTINCT FROM 'bool' OR ${table.writeMode} = 'overwrite'`,
    ),
    check("field_rules_rank_chk", sql`${table.rank} >= 0`),
    check(
      "field_rules_params_chk",
      sql`jsonb_typeof(${table.params}) = 'object'`,
    ),
    check(
      "field_rules_conditions_chk",
      sql`jsonb_typeof(${table.conditions}) = 'array'`,
    ),
  ],
);
