/**
 * `params` shapes of a field rule, per source / check type — OpenAPI-free
 * helpers shared by the create body and the service. No server-only.
 */

import { z } from "zod";

const fixedParamsSchema = z.object({ value: z.string().max(2000) });
const listValueParamsSchema = z.object({
  code: z.string().min(1).max(500),
});
const fieldParamsSchema = z.object({
  field_key: z.string().min(1).max(100),
});
const rawFieldParamsSchema = z.object({
  column: z.string().min(1).max(200),
});
const boolParamsSchema = z.object({
  otherwise: z.enum(["true", "false"]).optional(),
});

/** Shown instead of the default message when a check fails (optional). */
const checkMessageSchema = z.string().trim().max(500).optional();

const rangeBound = z.union([z.number(), z.string().min(1).max(100)]);
/** Limits are inclusive: max 40 accepts 40. Dates compare as dates. */
export const rangeParamsSchema = z.object({
  min: rangeBound.optional(),
  max: rangeBound.optional(),
  message: checkMessageSchema,
});
/** The whole value must match the pattern. */
export const regexParamsSchema = z.object({
  pattern: z.string().min(1).max(1000),
  flags: z
    .string()
    .regex(/^[a-z]*$/)
    .max(8)
    .optional(),
  /** How the pattern reads to a person, e.g. "2 letters, dash, 4 digits". */
  pattern_hint: z.string().trim().max(200).optional(),
  message: checkMessageSchema,
});
export const requiredParamsSchema = z.object({ message: checkMessageSchema });
export const uniqueParamsSchema = z.object({ message: checkMessageSchema });
/** Like range: attached without bounds, it checks nothing until they are set. */
export const lengthParamsSchema = z
  .object({
    min_length: z.number().int().min(0).optional(),
    max_length: z.number().int().min(1).optional(),
    message: checkMessageSchema,
  })
  .refine(
    (p) =>
      p.min_length === undefined ||
      p.max_length === undefined ||
      p.min_length <= p.max_length,
    { message: "min_length must not be greater than max_length" },
  );
export const forbiddenParamsSchema = z.object({
  values: z.array(z.string().trim().min(1).max(200)).max(200).optional(),
  message: checkMessageSchema,
});

/** Inline fill sources: validated by shape alone (no library rule involved). */
export const inlineFillParamsSchemas = {
  fixed: fixedParamsSchema,
  list_value: listValueParamsSchema,
  field: fieldParamsSchema,
  raw_field: rawFieldParamsSchema,
  bool: boolParamsSchema,
} as const;

export type InlineFillSource = keyof typeof inlineFillParamsSchemas;

export function isInlineFillSource(value: string): value is InlineFillSource {
  return value in inlineFillParamsSchemas;
}
