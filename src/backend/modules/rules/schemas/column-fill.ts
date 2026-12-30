/**
 * HTTP/API Zod DTOs for a column fill and the Dataset's column mappings —
 * OpenAPI source. No server-only.
 */

import { z } from "zod";

const columnWriteModeSchema = z.enum(["only_empty", "overwrite"]);

/**
 * Fill one enrichment column from one raw column, on the unsent rows of the
 * target tables that fill it from a raw column (one table, or all of them
 * and the rows not yet assigned). The choice is recorded as the Dataset's
 * column mapping: a row that joins one of those tables later gets it too.
 * Only fields with `fill_mode = raw_column` are filled this way (a list field
 * is `options`); an assigned row's value is converted to the field's type.
 */
export const columnFillBodySchema = z.object({
  /** Grid column id of the enrichment field (its work column). */
  field_key: z.string().min(1).max(63),
  /** Grid column id of the raw column to copy from. */
  raw_column: z.string().min(1).max(63),
  write_mode: columnWriteModeSchema.default("only_empty"),
  /**
   * Fill only the rows of this target table. Null or left out: every table
   * that fills the column from a raw column, and the rows not yet assigned.
   */
  target_table_id: z.string().min(1).nullable().optional(),
});

/** A raw column recorded as the source of an enrichment column in one table. */
export const columnMappingSchema = z.object({
  target_table_id: z.string(),
  /** The enrichment column (grid column id). */
  field_key: z.string(),
  /** The raw column (grid column id). */
  raw_column: z.string(),
  write_mode: columnWriteModeSchema,
  updated_at: z.string(),
});

export const columnMappingListSchema = z.object({
  items: z.array(columnMappingSchema),
});

export type ColumnMappingDto = z.infer<typeof columnMappingSchema>;
export type ColumnMappingListDto = z.infer<typeof columnMappingListSchema>;
export type ColumnFillBody = z.infer<typeof columnFillBodySchema>;
