import { z, type ZodType } from "zod";

import type { RegisteredSchemas } from "./register-components";

/** Required OCC header for PATCH / status-transition writes. */
export const ifMatchHeaderSchema = z.object({
  "If-Match": z
    .string()
    .min(1)
    .describe('Expected row_version (bare int, "n", or W/"n").'),
});

/** Optional OCC header for archive: when present it must match row_version (412 on stale). */
export const optionalIfMatchHeaderSchema = z.object({
  "If-Match": ifMatchHeaderSchema.shape["If-Match"].optional(),
});

/** Explicit confirmation that a structure change may affect existing datasets. */
export const confirmStructureQuerySchema = z.object({
  confirm_structure_change: z
    .boolean()
    .optional()
    .describe(
      "Set true to proceed when the catalog has datasets (without it the call fails with 409 and path `confirm_structure_change`).",
    ),
});

/** Required header for creating a Run (once per user action). */
export const idempotencyKeyHeaderSchema = z.object({
  "Idempotency-Key": z
    .string()
    .min(1)
    .describe(
      "Client-generated key, unique per user action; a replay returns the original run.",
    ),
});

export function jsonBody(schema: ZodType) {
  return {
    required: true as const,
    content: {
      "application/json": { schema },
    },
  };
}

export function jsonContent(schema: ZodType, description: string) {
  return {
    description,
    content: {
      "application/json": { schema },
    },
  };
}

export function problemContent(
  problemDetails: RegisteredSchemas["ProblemDetails"],
  description: string,
) {
  return {
    description,
    content: {
      "application/problem+json": { schema: problemDetails },
    },
  };
}

export function problems(
  problemDetails: RegisteredSchemas["ProblemDetails"],
  entries: Record<string, string>,
): Record<string, ReturnType<typeof problemContent>> {
  return Object.fromEntries(
    Object.entries(entries).map(([status, description]) => [
      status,
      problemContent(problemDetails, description),
    ]),
  );
}
