/**
 * Transforms catalog DTOs — OpenAPI source. No server-only.
 */

import { z } from "zod";

/** Local copy — module schemas cannot import other modules' schemas. */
const dataTypeSchema = z.enum([
  "text",
  "short",
  "long",
  "double",
  "date",
  "guid",
  "bool",
  "wkt",
]);

export const transformKeySchema = z.enum([
  "trim_text",
  "to_upper",
  "join_generic_columns",
  "xy_to_wkt",
  "wkt_last_point",
  "guid_generator",
  "is_number",
  "is_wkt",
  "geocoder",
  "translator",
]);

export type TransformKey = z.infer<typeof transformKeySchema>;

export const transformItemSchema = z.object({
  key: transformKeySchema,
  label: z.string(),
  runs: z.boolean(),
  input_types: z.array(dataTypeSchema),
  output_type: dataTypeSchema,
  params_keys: z.array(z.string()),
});

export const transformListSchema = z.object({
  items: z.array(transformItemSchema),
});

export type TransformList = z.infer<typeof transformListSchema>;
export type TransformItem = z.infer<typeof transformItemSchema>;
