import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const standardLookupLoads = pgTable("standard_lookup_loads", {
  catalogId: text("catalog_id").primaryKey(),
  status: text("status").notNull(),
  loadedAt: timestamp("loaded_at", { withTimezone: true }),
  errorMessage: text("error_message"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const standardAllowedNodes = pgTable(
  "standard_allowed_nodes",
  {
    catalogId: text("catalog_id").notNull(),
    targetTableId: text("target_table_id").notNull(),
    fieldKey: text("field_key").notNull(),
    code: text("code").notNull(),
    parentFieldKey: text("parent_field_key").notNull().default(""),
    parentCode: text("parent_code").notNull().default(""),
    isFloating: boolean("is_floating").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    primaryKey({
      columns: [
        table.catalogId,
        table.targetTableId,
        table.fieldKey,
        table.code,
        table.parentFieldKey,
        table.parentCode,
      ],
      name: "standard_allowed_nodes_pk",
    }),
    index("standard_allowed_nodes_union_idx").on(
      table.catalogId,
      table.fieldKey,
      table.parentFieldKey,
      table.parentCode,
    ),
  ],
);

export const standardAllowedPaths = pgTable(
  "standard_allowed_paths",
  {
    catalogId: text("catalog_id").notNull(),
    targetTableId: text("target_table_id").notNull(),
    fieldKey: text("field_key").notNull(),
    pathCodes: text("path_codes").array().notNull(),
    pathKey: text("path_key").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.catalogId,
        table.targetTableId,
        table.fieldKey,
        table.pathKey,
      ],
      name: "standard_allowed_paths_pk",
    }),
  ],
);

export const standardFieldTypes = pgTable(
  "standard_field_types",
  {
    catalogId: text("catalog_id").notNull(),
    targetTableId: text("target_table_id").notNull(),
    fieldKey: text("field_key").notNull(),
    dataType: text("data_type").notNull(),
    typeParams: jsonb("type_params").notNull().default({}),
  },
  (table) => [
    primaryKey({
      columns: [table.catalogId, table.targetTableId, table.fieldKey],
      name: "standard_field_types_pk",
    }),
  ],
);
