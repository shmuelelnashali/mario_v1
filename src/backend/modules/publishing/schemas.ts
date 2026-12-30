/** Commits — OpenAPI source. No server-only. */

import { z } from "zod";

const commitStatusSchema = z.enum([
  "ready",
  "running",
  "completed",
  "failed",
  "cancelled",
]);

export const commitSchema = z.object({
  id: z.string(),
  dataset_id: z.string(),
  run_id: z.string().nullable(),
  status: commitStatusSchema,
  total_rows: z.number().int(),
  published_rows: z.number().int(),
  failed_rows: z.number().int(),
  attempts: z.number().int(),
  error_message: z.string().nullable(),
  approved_by: z.string(),
  created_at: z.string().datetime(),
  started_at: z.string().datetime().nullable(),
  finished_at: z.string().datetime().nullable(),
});

export const commitListResponseSchema = z.object({
  items: z.array(commitSchema),
});

export const commitDetailSchema = commitSchema.extend({
  refused_rows: z
    .array(z.object({ row_id: z.string(), reason: z.string() }))
    .describe("Rows the target did not take, up to 100."),
});

export const retryCommitBodySchema = z.object({
  accept_structure_change: z
    .boolean()
    .optional()
    .describe(
      "Accept the feature classes as they are now. Needs edit_catalog_schema.",
    ),
});

export type CommitDto = z.infer<typeof commitSchema>;
export type CommitDetailDto = z.infer<typeof commitDetailSchema>;
export type CommitListResponse = z.infer<typeof commitListResponseSchema>;
export type RetryCommitBody = z.infer<typeof retryCommitBodySchema>;
