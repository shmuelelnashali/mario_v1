import { z } from "zod";

const runStatusSchema = z.enum([
  "queued",
  "running",
  "completed",
  "failed",
  "cancelled",
]);

export const runSchema = z.object({
  id: z.string(),
  operation_type: z.string(),
  status: runStatusSchema,
  progress: z.number().int().min(0).max(100),
  stage: z.string().nullable(),
  error_message: z.string().nullable(),
  cancel_requested: z.boolean(),
  dataset_id: z.string().nullable(),
  /** Counters of a finished suggestion run; null for imports. */
  result: z.record(z.string(), z.unknown()).nullable(),
  subject_id: z.string().nullable(),
  created_by: z.string(),
  created_at: z.string().datetime(),
  started_at: z.string().datetime().nullable(),
  finished_at: z.string().datetime().nullable(),
});

export type RunDto = z.infer<typeof runSchema>;

export const suggestionRunBodySchema = z.object({
  rule_ids: z.array(z.string().min(1)).max(200).optional(),
});

export type SuggestionRunBody = z.infer<typeof suggestionRunBodySchema>;
