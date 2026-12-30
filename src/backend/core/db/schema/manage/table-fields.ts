import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { fieldDefinitions } from "./field-definitions";
import { catalogTables } from "./catalogs";

export const tableFields = pgTable(
  "table_fields",
  {
    id: text("id").primaryKey(),
    catalogId: text("catalog_id").notNull(),
    catalogTableId: text("catalog_table_id").notNull(),
    fieldDefinitionId: text("field_definition_id")
      .notNull()
      .references(() => fieldDefinitions.id, { onDelete: "restrict" }),
    dataType: text("data_type").notNull(),
    typeParams: jsonb("type_params").notNull().default({}),
    physicalName: text("physical_name").notNull(),
    fillMode: text("fill_mode").notNull().default("manual"),
    isId: boolean("is_id").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    parentFieldId: text("parent_field_id"),
    depth: integer("depth").notNull().default(0),
    parentDepth: integer("parent_depth").notNull().default(-1),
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
      name: "table_fields_catalog_table_fk",
    }).onDelete("restrict"),
    // Target of the composite FK from field_rules: a link stays in its field's catalog.
    uniqueIndex("table_fields_id_catalog_id_uidx").on(
      table.id,
      table.catalogId,
    ),
    // Same table + depth for parent composite FK.
    uniqueIndex("table_fields_id_table_depth_uidx").on(
      table.id,
      table.catalogTableId,
      table.depth,
    ),
    uniqueIndex("table_fields_table_field_uidx").on(
      table.catalogTableId,
      table.fieldDefinitionId,
    ),
    uniqueIndex("table_fields_is_id_uidx")
      .on(table.catalogTableId)
      .where(sql`${table.isId} = true`),
    foreignKey({
      columns: [table.parentFieldId, table.catalogTableId, table.parentDepth],
      foreignColumns: [table.id, table.catalogTableId, table.depth],
      name: "table_fields_parent_fk",
    }).onDelete("restrict"),
    check(
      "table_fields_data_type_chk",
      sql`${table.dataType} IN ('text', 'short', 'long', 'double', 'date', 'guid', 'bool', 'wkt')`,
    ),
    check(
      "table_fields_fill_mode_chk",
      sql`${table.fillMode} IN ('manual', 'options', 'raw_column')`,
    ),
    check(
      "table_fields_depth_chk",
      sql`${table.depth} = ${table.parentDepth} + 1 AND ${table.depth} >= 0`,
    ),
    check(
      "table_fields_root_chk",
      sql`(${table.parentFieldId} IS NULL AND ${table.parentDepth} = -1) OR (${table.parentFieldId} IS NOT NULL)`,
    ),
    check(
      "table_fields_child_options_chk",
      sql`${table.parentFieldId} IS NULL OR ${table.fillMode} = 'options'`,
    ),
    check(
      "table_fields_is_id_guid_chk",
      sql`${table.isId} = false OR ${table.dataType} = 'guid'`,
    ),
  ],
);

export const tableFieldValues = pgTable(
  "table_field_values",
  {
    id: text("id").primaryKey(),
    tableFieldId: text("table_field_id")
      .notNull()
      .references(() => tableFields.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    labelHe: text("label_he").notNull(),
    status: text("status").notNull().default("active"),
    rowVersion: integer("row_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("table_field_values_id_field_uidx").on(
      table.id,
      table.tableFieldId,
    ),
    uniqueIndex("table_field_values_field_code_uidx").on(
      table.tableFieldId,
      table.code,
    ),
    check(
      "table_field_values_status_chk",
      sql`${table.status} IN ('active', 'retired')`,
    ),
  ],
);

export const tableFieldNodes = pgTable(
  "table_field_nodes",
  {
    id: text("id").primaryKey(),
    tableFieldId: text("table_field_id").notNull(),
    valueId: text("value_id").notNull(),
    parentFieldId: text("parent_field_id"),
    parentNodeId: text("parent_node_id"),
    sortOrder: integer("sort_order").notNull().default(0),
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
      columns: [table.valueId, table.tableFieldId],
      foreignColumns: [tableFieldValues.id, tableFieldValues.tableFieldId],
      name: "table_field_nodes_value_fk",
    }).onDelete("cascade"),
    uniqueIndex("table_field_nodes_id_field_uidx").on(
      table.id,
      table.tableFieldId,
    ),
    // Same value under same parent at most once (NULL parent → '').
    uniqueIndex("table_field_nodes_value_parent_uidx").on(
      table.tableFieldId,
      table.valueId,
      sql`coalesce(${table.parentNodeId}, '')`,
    ),
    foreignKey({
      columns: [table.parentNodeId, table.parentFieldId],
      foreignColumns: [table.id, table.tableFieldId],
      name: "table_field_nodes_parent_fk",
    }).onDelete("restrict"),
    check(
      "table_field_nodes_parent_pair_chk",
      sql`(${table.parentNodeId} IS NULL AND ${table.parentFieldId} IS NULL) OR (${table.parentNodeId} IS NOT NULL AND ${table.parentFieldId} IS NOT NULL)`,
    ),
  ],
);
