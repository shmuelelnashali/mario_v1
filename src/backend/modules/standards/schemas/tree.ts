/**
 * Value / node / hierarchy Zod DTOs for standards — OpenAPI source.
 * No server-only.
 */

import { z } from "zod";

const valueStatusSchema = z.enum(["active", "retired"]);

export const tableFieldValueSchema = z.object({
  id: z.string(),
  table_field_id: z.string(),
  code: z.string().min(1).max(200),
  label_he: z.string().min(1).max(200),
  status: valueStatusSchema,
  row_version: z.number().int(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export const tableFieldValueListResponseSchema = z.object({
  items: z.array(tableFieldValueSchema),
});

export const createTableFieldValueBodySchema = z.object({
  code: z.string().min(1).max(200),
  label_he: z.string().min(1).max(200),
});

export const patchTableFieldValueBodySchema = z
  .object({
    code: z.string().min(1).max(200).optional(),
    label_he: z.string().min(1).max(200).optional(),
    status: valueStatusSchema.optional(),
  })
  .refine(
    (v) =>
      v.code !== undefined ||
      v.label_he !== undefined ||
      v.status !== undefined,
    { message: "At least one field is required" },
  );

export const tableFieldNodeSchema = z.object({
  id: z.string(),
  table_field_id: z.string(),
  value_id: z.string(),
  parent_field_id: z.string().nullable(),
  parent_node_id: z.string().nullable(),
  sort_order: z.number().int(),
  row_version: z.number().int(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export const tableFieldNodeListResponseSchema = z.object({
  items: z.array(tableFieldNodeSchema),
});

export const createTableFieldNodeBodySchema = z.object({
  value_id: z.string().min(1),
  parent_node_id: z.string().nullable().optional(),
  sort_order: z.number().int().optional(),
});

export const patchTableFieldNodeBodySchema = z
  .object({
    parent_node_id: z.string().nullable().optional(),
    sort_order: z.number().int().optional(),
  })
  .refine((v) => v.parent_node_id !== undefined || v.sort_order !== undefined, {
    message: "At least one field is required",
  });

export const hierarchyOptionsQuerySchema = z.object({
  field_key: z.string().min(1),
  catalog_table_id: z.string().optional(),
  parents: z.record(z.string(), z.string()).optional(),
});

const hierarchyOptionSchema = z.object({
  code: z.string(),
  present_in_table_ids: z.array(z.string()),
});

export const hierarchyOptionsResponseSchema = z.object({
  items: z.array(hierarchyOptionSchema),
});

export type TableFieldValueDto = z.infer<typeof tableFieldValueSchema>;
export type CreateTableFieldValueBody = z.infer<
  typeof createTableFieldValueBodySchema
>;
export type PatchTableFieldValueBody = z.infer<
  typeof patchTableFieldValueBodySchema
>;
export type TableFieldNodeDto = z.infer<typeof tableFieldNodeSchema>;
export type CreateTableFieldNodeBody = z.infer<
  typeof createTableFieldNodeBodySchema
>;
export type PatchTableFieldNodeBody = z.infer<
  typeof patchTableFieldNodeBodySchema
>;
