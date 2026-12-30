/**
 * Field-definition / table-field Zod DTOs for standards — OpenAPI source.
 * No `server-only`: imported by `pnpm openapi:gen`.
 */

import { z } from "zod";

// --- data_type + type_params (table_fields) ---

export const dataTypeSchema = z.enum([
  "text",
  "short",
  "long",
  "double",
  "date",
  "guid",
  "bool",
  "wkt",
]);

export type DataType = z.infer<typeof dataTypeSchema>;

const wktGeometryTypeSchema = z.enum([
  "point",
  "line",
  "polygon",
  "multipoint",
  "multiline",
  "multipolygon",
  "any",
]);

const targetStorageSchema = z.record(z.string(), z.unknown()).optional();

const textTypeParamsSchema = z.object({
  max_length: z.number().int().positive().optional(),
  target_storage: targetStorageSchema,
});

const integerTypeParamsSchema = z.object({
  min: z.number().int().optional(),
  max: z.number().int().optional(),
  target_storage: targetStorageSchema,
});

const doubleTypeParamsSchema = z.object({
  precision: z.number().int().positive().optional(),
  scale: z.number().int().nonnegative().optional(),
  target_storage: targetStorageSchema,
});

const dateTypeParamsSchema = z.object({
  with_time: z.boolean().default(false),
  target_storage: targetStorageSchema,
});

const emptyTypeParamsSchema = z.object({
  target_storage: targetStorageSchema,
});

const wktTypeParamsSchema = z.object({
  geometry_type: wktGeometryTypeSchema.default("any"),
  srid: z.number().int().optional(),
  target_storage: targetStorageSchema,
});

const typeParamsByDataType = {
  text: textTypeParamsSchema,
  short: integerTypeParamsSchema,
  long: integerTypeParamsSchema,
  double: doubleTypeParamsSchema,
  date: dateTypeParamsSchema,
  guid: emptyTypeParamsSchema,
  bool: emptyTypeParamsSchema,
  wkt: wktTypeParamsSchema,
} as const;

/** JSON Schema (draft 2020-12, input side) of `type_params` for every data type. */
export function buildTypeParamsJsonSchemas(): Record<
  DataType,
  Record<string, unknown>
> {
  const result = {} as Record<DataType, Record<string, unknown>>;
  for (const dataType of dataTypeSchema.options) {
    const schema: Record<string, unknown> = z.toJSONSchema(
      typeParamsByDataType[dataType],
      { io: "input" },
    );
    delete schema.$schema;
    result[dataType] = schema;
  }
  return result;
}

export const typeParamsSchema = z.discriminatedUnion("data_type", [
  z.object({ data_type: z.literal("text"), type_params: textTypeParamsSchema }),
  z.object({
    data_type: z.literal("short"),
    type_params: integerTypeParamsSchema,
  }),
  z.object({
    data_type: z.literal("long"),
    type_params: integerTypeParamsSchema,
  }),
  z.object({
    data_type: z.literal("double"),
    type_params: doubleTypeParamsSchema,
  }),
  z.object({ data_type: z.literal("date"), type_params: dateTypeParamsSchema }),
  z.object({
    data_type: z.literal("guid"),
    type_params: emptyTypeParamsSchema,
  }),
  z.object({
    data_type: z.literal("bool"),
    type_params: emptyTypeParamsSchema,
  }),
  z.object({ data_type: z.literal("wkt"), type_params: wktTypeParamsSchema }),
]);

export type TypeParams = z.infer<typeof typeParamsSchema>["type_params"];

export function parseTypeParams(
  dataType: DataType,
  raw: unknown,
): Record<string, unknown> {
  const schema = typeParamsByDataType[dataType];
  return schema.parse(raw ?? {});
}

const castKindSchema = z.enum(["always", "by_value", "never"]);
export type CastKind = z.infer<typeof castKindSchema>;

export const fieldTypesOptionsSchema = z.object({
  data_types: z.array(dataTypeSchema),
  type_params: z.record(z.string(), z.array(z.string())),
  /** JSON Schema of `type_params` per data type — drives the generic UI form. */
  type_params_schema: z.record(z.string(), z.record(z.string(), z.unknown())),
  cast_matrix: z.record(
    dataTypeSchema,
    z.record(dataTypeSchema, castKindSchema),
  ),
});

export type FieldTypesOptions = z.infer<typeof fieldTypesOptionsSchema>;

// --- field definitions ---

/** English field key: lowercase letter, then up to 62 [a-z0-9_]. */
export const fieldKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,62}$/, "Invalid field key");

export const fieldDefinitionStatusSchema = z.enum([
  "proposed",
  "approved",
  "rejected",
  "retired",
]);

export const fieldDefinitionSchema = z.object({
  id: z.string(),
  key: fieldKeySchema,
  label_he: z.string().min(1).max(200),
  description: z.string().max(4000).nullable(),
  notes: z.string().max(4000).nullable(),
  status: fieldDefinitionStatusSchema,
  rejection_reason: z.string().max(2000).nullable(),
  proposed_by: z.string(),
  proposed_for_catalog_id: z.string().nullable(),
  decided_by: z.string().nullable(),
  decided_at: z.string().datetime().nullable(),
  is_system: z.boolean(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  row_version: z.number().int(),
});

export const fieldDefinitionListResponseSchema = z.object({
  items: z.array(fieldDefinitionSchema),
});

export const createFieldDefinitionBodySchema = z.object({
  key: fieldKeySchema,
  label_he: z.string().min(1).max(200),
  description: z.string().max(4000).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  proposed_for_catalog_id: z.string().min(1),
});

export const patchFieldDefinitionBodySchema = z
  .object({
    key: fieldKeySchema.optional(),
    label_he: z.string().min(1).max(200).optional(),
    description: z.string().max(4000).nullable().optional(),
    notes: z.string().max(4000).nullable().optional(),
  })
  .refine(
    (value) =>
      value.key !== undefined ||
      value.label_he !== undefined ||
      value.description !== undefined ||
      value.notes !== undefined,
    { message: "At least one field is required" },
  );

export const rejectFieldDefinitionBodySchema = z.object({
  reason: z.string().min(1).max(2000),
});

export type FieldDefinitionDto = z.infer<typeof fieldDefinitionSchema>;
export type CreateFieldDefinitionBody = z.infer<
  typeof createFieldDefinitionBodySchema
>;
export type PatchFieldDefinitionBody = z.infer<
  typeof patchFieldDefinitionBodySchema
>;
export type RejectFieldDefinitionBody = z.infer<
  typeof rejectFieldDefinitionBodySchema
>;
export type FieldDefinitionStatus = z.infer<typeof fieldDefinitionStatusSchema>;

// --- table fields / values / nodes ---

/**
 * How a field is filled: by hand, from its value list (and hierarchy), or by
 * copying a raw column the user picks in processing ("raw_column").
 */
const fillModeSchema = z.enum(["manual", "options", "raw_column"]);

export const tableFieldSchema = z.object({
  id: z.string(),
  catalog_id: z.string(),
  catalog_table_id: z.string(),
  field_definition_id: z.string(),
  data_type: dataTypeSchema,
  type_params: z.record(z.string(), z.unknown()),
  physical_name: z.string().min(1).max(128),
  fill_mode: fillModeSchema,
  is_id: z.boolean(),
  sort_order: z.number().int(),
  parent_field_id: z.string().nullable(),
  depth: z.number().int(),
  row_version: z.number().int(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export const tableFieldListResponseSchema = z.object({
  items: z.array(tableFieldSchema),
});

export const createTableFieldBodySchema = z
  .object({
    field_definition_id: z.string().min(1),
    catalog_table_id: z.string().min(1),
    data_type: dataTypeSchema,
    type_params: z.record(z.string(), z.unknown()).optional(),
    physical_name: fieldKeySchema.optional(),
    fill_mode: fillModeSchema.optional(),
    sort_order: z.number().int().optional(),
    parent_field_id: z.string().nullable().optional(),
  })
  .superRefine((body, ctx) => {
    const schema = typeParamsByDataType[body.data_type];
    const parsed = schema.safeParse(body.type_params ?? {});
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({
          code: "custom",
          message: issue.message,
          path: ["type_params", ...issue.path],
        });
      }
    }
  });

export const patchTableFieldBodySchema = z
  .object({
    data_type: dataTypeSchema.optional(),
    type_params: z.record(z.string(), z.unknown()).optional(),
    physical_name: fieldKeySchema.optional(),
    fill_mode: fillModeSchema.optional(),
    sort_order: z.number().int().optional(),
    parent_field_id: z.string().nullable().optional(),
  })
  .refine(
    (v) =>
      v.data_type !== undefined ||
      v.type_params !== undefined ||
      v.physical_name !== undefined ||
      v.fill_mode !== undefined ||
      v.sort_order !== undefined ||
      v.parent_field_id !== undefined,
    { message: "At least one field is required" },
  );

export type TableFieldDto = z.infer<typeof tableFieldSchema>;
export type CreateTableFieldBody = z.infer<typeof createTableFieldBodySchema>;
export type PatchTableFieldBody = z.infer<typeof patchTableFieldBodySchema>;
