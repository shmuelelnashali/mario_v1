/**
 * HTTP/API Zod DTOs for table routes (row → target table) — OpenAPI source.
 * No server-only.
 */

import { z } from "zod";

import { conditionsV1Schema, timestampSchema } from "./shared";

export const tableRouteSchema = z.object({
  id: z.string(),
  catalog_id: z.string(),
  catalog_table_id: z.string(),
  name: z.string().nullable(),
  description: z.string().nullable(),
  conditions: conditionsV1Schema,
  rank: z.number().int(),
  is_active: z.boolean(),
  row_version: z.number().int(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

export const tableRouteListResponseSchema = z.object({
  items: z.array(tableRouteSchema),
});

export const createTableRouteBodySchema = z.object({
  catalog_table_id: z.string().min(1),
  name: z.string().min(1).max(200).nullable().optional(),
  description: z.string().max(2000).nullable().optional(),
  conditions: conditionsV1Schema.optional(),
  rank: z.number().int().nonnegative().optional(),
  is_active: z.boolean().optional(),
});

export const patchTableRouteBodySchema = z
  .object({
    catalog_table_id: z.string().min(1).optional(),
    name: z.string().min(1).max(200).nullable().optional(),
    description: z.string().max(2000).nullable().optional(),
    conditions: conditionsV1Schema.optional(),
    rank: z.number().int().nonnegative().optional(),
    is_active: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.catalog_table_id !== undefined ||
      value.name !== undefined ||
      value.description !== undefined ||
      value.conditions !== undefined ||
      value.rank !== undefined ||
      value.is_active !== undefined,
    { message: "At least one field is required" },
  );

export type TableRouteDto = z.infer<typeof tableRouteSchema>;
export type CreateTableRouteBody = z.infer<typeof createTableRouteBodySchema>;
export type PatchTableRouteBody = z.infer<typeof patchTableRouteBodySchema>;
