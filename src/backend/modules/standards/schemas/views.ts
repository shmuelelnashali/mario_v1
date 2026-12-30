/**
 * Catalog VIEW query DTOs — OpenAPI source.
 */

import { z } from "zod";

const catalogViewEntityStatusSchema = z.enum([
  "created",
  "processing",
  "overwritten",
  "failed",
]);

const catalogViewStreamStatusSchema = z.enum([
  "sent",
  "streaming",
  "success",
  "failed",
]);

const catalogViewFieldRefSchema = z.object({
  field_key: z.string(),
  sort_order: z.number().int(),
});

export const catalogViewVersionSchema = z.object({
  id: z.string(),
  view_id: z.string(),
  catalog_id: z.string(),
  version_number: z.number().int(),
  alias: z.string(),
  description: z.string().nullable(),
  sql_text: z.string(),
  geometry_field_key: z.string(),
  table_ids: z.array(z.string()),
  fields: z.array(catalogViewFieldRefSchema),
  entity_status: catalogViewEntityStatusSchema.nullable(),
  stream_status: catalogViewStreamStatusSchema.nullable(),
  created_at: z.string().datetime(),
  created_by: z.string().nullable(),
});

export const catalogViewSchema = z.object({
  id: z.string(),
  catalog_id: z.string(),
  name: z.string(),
  latest_version: catalogViewVersionSchema,
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export const catalogViewListResponseSchema = z.object({
  items: z.array(catalogViewSchema),
});

export const catalogViewVersionListResponseSchema = z.object({
  items: z.array(catalogViewVersionSchema),
});

const viewNameSchema = z.string().min(1).max(128);
const viewTableIdsSchema = z.array(z.string().min(1).max(64)).min(1).max(500);
const viewFieldKeySchema = z.string().min(1).max(63);
const viewFieldKeysSchema = z.array(viewFieldKeySchema).min(1).max(1000);

export const generateCatalogViewSqlBodySchema = z.object({
  name: viewNameSchema,
  table_ids: viewTableIdsSchema,
  field_keys: viewFieldKeysSchema,
});

export const generateCatalogViewSqlResponseSchema = z.object({
  sql_text: z.string(),
});

export const saveCatalogViewBodySchema = z.object({
  name: viewNameSchema,
  alias: z.string().min(1).max(200),
  description: z.string().max(4000).nullable().optional(),
  table_ids: viewTableIdsSchema,
  field_keys: viewFieldKeysSchema,
  geometry_field_key: viewFieldKeySchema,
  sql_text: z.string().min(1).max(200_000),
});

export type CatalogViewDto = z.infer<typeof catalogViewSchema>;
export type SaveCatalogViewBody = z.infer<typeof saveCatalogViewBodySchema>;
export type CatalogViewVersionDto = z.infer<typeof catalogViewVersionSchema>;
export type CatalogViewEntityStatus = z.infer<
  typeof catalogViewEntityStatusSchema
>;
export type CatalogViewStreamStatus = z.infer<
  typeof catalogViewStreamStatusSchema
>;
export type GenerateCatalogViewSqlBody = z.infer<
  typeof generateCatalogViewSqlBodySchema
>;
export type GenerateCatalogViewSqlResponse = z.infer<
  typeof generateCatalogViewSqlResponseSchema
>;
