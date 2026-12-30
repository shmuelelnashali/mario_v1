/**
 * A work row's validation results as the API returns them — OpenAPI source.
 * Local copy of the validation module's issue (schemas cannot import other
 * modules' schemas); keep the two in step.
 * Docs (Hebrew): docs/validation.md
 */

import { z } from "zod";

export const validationIssueSchema = z.object({
  field: z.string().describe("Work column (field key) that failed."),
  rule_id: z
    .string()
    .optional()
    .describe(
      "The library rule; missing for the system checks (type, allowed) and the route warning.",
    ),
  check: z.enum([
    "type",
    "allowed",
    "route",
    "required",
    "range",
    "regex",
    "transform",
    "length",
    "forbidden",
    "unique",
  ]),
  severity: z.enum(["error", "warning"]),
  reason: z.enum([
    "empty",
    "not_number",
    "too_small",
    "too_big",
    "too_short",
    "too_long",
    "no_match",
    "forbidden",
    "duplicate",
    "bad_type",
    "bad_geometry",
    "not_allowed",
    "route_mismatch",
  ]),
  value: z
    .string()
    .optional()
    .describe(
      "The value checked, trimmed; for route_mismatch, the route's name.",
    ),
  limit: z
    .union([z.number(), z.string()])
    .optional()
    .describe(
      "The bound that was crossed, the pattern's hint, the field's data type (bad_type, bad_geometry), or the table the route points to (route_mismatch).",
    ),
  count: z
    .number()
    .int()
    .optional()
    .describe("Duplicate: how many rows hold the value."),
  message: z.string().optional().describe("The link's own message, if set."),
});

export const validationRunResultSchema = z.object({
  kind: z.literal("validate"),
  fingerprint: z
    .string()
    .optional()
    .describe("Digest of the rules checked against (missing on old runs)."),
  checked: z.number().int(),
  errors: z.number().int(),
  warnings: z.number().int(),
  valid: z.number().int(),
  unassigned: z.number().int(),
});

export const validationStateSchema = z.object({
  is_stale: z
    .boolean()
    .describe(
      "True when the stored results do not match the catalog's current rules (or were never computed).",
    ),
  active_run_id: z
    .string()
    .nullable()
    .describe("The validate run in progress, if any."),
});

export type DatasetValidationIssue = z.infer<typeof validationIssueSchema>;
