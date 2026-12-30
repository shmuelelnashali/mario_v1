/** HTTP/API Zod DTOs for uploads — OpenAPI source. No server-only. */

import { z } from "zod";

const detectedFormatSchema = z.enum(["csv", "json", "xlsx", "shp", "gdb"]);

export const ingestionColumnConfigSchema = z.object({
  source_name: z.string(),
  physical_name: z.string(),
  pg_type: z.string(),
  nullable: z.boolean(),
  sample_values: z.array(z.string()),
});

export const uploadResponseSchema = z.object({
  upload_id: z.string(),
  original_file_name: z.string(),
  size_bytes: z.number().int(),
  detected_format: detectedFormatSchema.nullable(),
  status: z.string(),
  checksum_sha256: z.string().nullable(),
  dataset_id: z.string().nullable(),
  catalog_id: z.string().nullable(),
  layers: z.array(
    z.object({
      key: z.string(),
      display_name: z.string(),
      selected: z.boolean(),
      imported_rows: z.number().int().nullable(),
      column_config: z.array(ingestionColumnConfigSchema).nullable(),
    }),
  ),
  run_id: z.string().nullable(),
  inspect_loaded: z
    .number()
    .int()
    .nullable()
    .describe("Bytes processed during an in-flight inspect; null when idle."),
  inspect_total: z
    .number()
    .int()
    .nullable()
    .describe("Total bytes for an in-flight inspect; null when idle."),
});

export const uploadListItemSchema = z.object({
  upload_id: z.string(),
  original_file_name: z.string(),
  size_bytes: z.number().int(),
  detected_format: detectedFormatSchema.nullable(),
  status: z.string(),
  dataset_id: z.string().nullable(),
  uploaded_by: z.string(),
  uploader_display_name: z.string(),
  created_at: z.string().datetime(),
});

export const uploadListResponseSchema = z.object({
  items: z.array(uploadListItemSchema),
});

export const createUploadBatchBodySchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  catalog_id: z.string().trim().min(1).optional(),
});

export const uploadBatchResponseSchema = z.object({
  batch_id: z.string(),
  name: z.string(),
  uploaded_by: z.string(),
  catalog_id: z.string().nullable(),
  file_count: z.number().int().nonnegative(),
  created_at: z.string().datetime(),
});

const uploadBatchPageSizeSchema = z.union([
  z.literal(5),
  z.literal(10),
  z.literal(20),
  z.literal(50),
]);

export const uploadBatchListQuerySchema = z.object({
  scope: z.enum(["mine", "all"]).default("mine"),
  uploaded_by: z.string().trim().min(1).optional(),
  uploader: z.string().trim().min(1).max(200).optional(),
  catalog_id: z.string().trim().min(1).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().pipe(uploadBatchPageSizeSchema).default(10),
});

export const uploadBatchListItemSchema = z.object({
  batch_id: z.string(),
  name: z.string(),
  uploaded_by: z.string(),
  uploader_display_name: z.string(),
  created_at: z.string().datetime(),
  catalog_id: z.string().nullable(),
  catalog_name: z.string().nullable(),
  file_count: z.number().int().nonnegative(),
  file_names: z.array(z.string()),
  status: z.string(),
  dataset_ids: z.array(z.string()),
  approved_count: z.number().int().nonnegative().nullable(),
  in_progress_count: z.number().int().nonnegative().nullable(),
});

export const uploadBatchListResponseSchema = z.object({
  items: z.array(uploadBatchListItemSchema),
  page: z.number().int().min(1),
  page_size: uploadBatchPageSizeSchema,
  total: z.number().int().nonnegative(),
});

const uploadBatchFileSchema = z.object({
  upload_id: z.string(),
  original_file_name: z.string(),
  status: z.string(),
  dataset_id: z.string().nullable(),
});

export const uploadBatchDetailSchema = uploadBatchListItemSchema.extend({
  files: z.array(uploadBatchFileSchema),
});

export const inspectResponseSchema = z.object({
  upload_id: z.string(),
  format: detectedFormatSchema,
  layers: z.array(
    z.object({
      key: z.string(),
      display_name: z.string(),
      row_count_estimate: z.number().int().nullable(),
    }),
  ),
  notes: z.array(z.string()),
});

export const associationBodySchema = z.object({
  catalog_id: z.string().min(1),
});

export const importResponseSchema = z.object({
  run_id: z.string(),
  dataset_id: z.string(),
  upload_id: z.string(),
});

const fileServiceQueryFieldSchema = z.enum([
  "item_id",
  "file_id",
  "file_name",
  "file_path",
  "file_md5",
  "extension",
]);

export const fileServiceSourcesResponseSchema = z.object({
  sources: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      query_fields: z.array(fileServiceQueryFieldSchema).min(1),
    }),
  ),
});

const idListSchema = z.array(z.string().trim().min(1)).max(100);

const timeRangeSchema = z.object({
  lte: z.string().trim().min(1).optional(),
  gt: z.string().trim().min(1).optional(),
});

const fileServiceSearchFieldsSchema = z.object({
  item_id: idListSchema.optional(),
  file_id: idListSchema.optional(),
  file_name: idListSchema.optional(),
  file_path: idListSchema.optional(),
  file_md5: idListSchema.optional(),
  extension: idListSchema.optional(),
});

const SEARCH_KEYS = [
  "item_id",
  "file_id",
  "file_name",
  "file_path",
  "file_md5",
  "extension",
] as const;

function hasSearchValue(
  body: Partial<Record<(typeof SEARCH_KEYS)[number], string[]>>,
): boolean {
  return SEARCH_KEYS.some((key) => (body[key]?.length ?? 0) > 0);
}

export const fileServiceMetadataBodySchema = fileServiceSearchFieldsSchema
  .extend({
    record_collection_time: timeRangeSchema.optional(),
  })
  .refine(hasSearchValue, { message: "Provide at least one filter" });

const fileServiceLayerMetadataSchema = z.object({
  layer_name: z.string(),
  layer_features_count: z.number().int().nonnegative(),
  spatial_reference_name: z.string().nullable(),
  geometry_type: z.string().nullable(),
  exist_layer: z.string().nullable(),
  group_id: z
    .number()
    .int()
    .positive()
    .describe("Layers with the same set of field keys share a group id."),
});

const fileServiceFileMetadataSchema = z.object({
  file_id: z.string(),
  file_name: z.string().nullable(),
  file_path: z.string().nullable(),
  file_md5: z.string().nullable(),
  extension: z.string().nullable(),
  record_collection_time: z.string().nullable(),
  create_date: z.string().nullable(),
  last_modified_date: z.string().nullable(),
  file_features_count: z.number().int().nonnegative().nullable(),
  layers: z.array(fileServiceLayerMetadataSchema),
});

export const fileServiceMetadataResponseSchema = z.object({
  success: z.literal(true),
  layers: z.array(
    z.object({
      item_id: z.string(),
      files: z.array(fileServiceFileMetadataSchema),
    }),
  ),
});

const fileServiceLayerChoiceSchema = z.object({
  file_id: z.string().trim().min(1),
  layer_name: z.string().trim().min(1),
  to_upload: z.boolean(),
  group_id: z.number().int().positive(),
  file_features_count: z.number().int().nonnegative(),
  upload_database_layer: z.string().trim().min(1).optional(),
  crs: z.string().trim().min(1).optional(),
  wkt_field: z.string().trim().min(1).optional(),
});

export const fileServiceUploadBodySchema = z.object({
  catalog_id: z.string().trim().min(1),
  query_fields: fileServiceSearchFieldsSchema.default({}),
  unite_layers: z.boolean().default(false),
  layers: z.array(fileServiceLayerChoiceSchema).min(1).max(200),
  give_suggestion: z.boolean().default(true),
  apply_tagging_suggestions: z.boolean().default(false),
  layers_to_insert: z.array(z.string()).default([]),
});

export const fileServiceUploadsResponseSchema = z.object({
  uploads: z.array(uploadResponseSchema),
});

export type AssociationBody = z.infer<typeof associationBodySchema>;
export type FileServiceSourcesResponse = z.infer<
  typeof fileServiceSourcesResponseSchema
>;
export type FileServiceMetadataBody = z.infer<
  typeof fileServiceMetadataBodySchema
>;
export type FileServiceMetadataResponse = z.infer<
  typeof fileServiceMetadataResponseSchema
>;
export type FileServiceLayerChoice = z.infer<
  typeof fileServiceLayerChoiceSchema
>;
export type FileServiceUploadBody = z.infer<typeof fileServiceUploadBodySchema>;
export type FileServiceUploadsResponse = z.infer<
  typeof fileServiceUploadsResponseSchema
>;
export type ImportResponse = z.infer<typeof importResponseSchema>;

export type UploadResponse = z.infer<typeof uploadResponseSchema>;
export type UploadListItem = z.infer<typeof uploadListItemSchema>;
export type UploadListResponse = z.infer<typeof uploadListResponseSchema>;
export type CreateUploadBatchBody = z.infer<typeof createUploadBatchBodySchema>;
export type UploadBatchResponse = z.infer<typeof uploadBatchResponseSchema>;
export type UploadBatchListQuery = z.infer<typeof uploadBatchListQuerySchema>;
export type UploadBatchListItem = z.infer<typeof uploadBatchListItemSchema>;
export type UploadBatchListResponse = z.infer<
  typeof uploadBatchListResponseSchema
>;
export type UploadBatchDetail = z.infer<typeof uploadBatchDetailSchema>;
export type InspectResponse = z.infer<typeof inspectResponseSchema>;
