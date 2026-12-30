/**
 * HTTP/API Zod DTOs for the global rule library — OpenAPI source. No server-only.
 */

import { z } from "zod";

import {
  dataTypeSchema,
  jsonObjectSchema,
  ruleActionSchema,
  timestampSchema,
} from "./shared";

const ruleTypeSchema = z.enum([
  "transform",
  "required",
  "range",
  "regex",
  "length",
  "forbidden",
  "unique",
]);

export const ruleSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  action: ruleActionSchema,
  type: ruleTypeSchema,
  transform_key: z.string().nullable(),
  default_params: jsonObjectSchema,
  applicable_types: z.array(dataTypeSchema),
  row_version: z.number().int(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

export const ruleListResponseSchema = z.object({
  items: z.array(ruleSchema),
});

export const createRuleBodySchema = z
  .object({
    name: z.string().min(1).max(200),
    description: z.string().max(2000).nullable().optional(),
    action: ruleActionSchema,
    type: ruleTypeSchema,
    transform_key: z.string().min(1).max(100).nullable().optional(),
    default_params: jsonObjectSchema.optional(),
    applicable_types: z.array(dataTypeSchema).max(8).optional(),
  })
  .superRefine((body, ctx) => {
    if (body.action === "fill" && body.type !== "transform") {
      ctx.addIssue({
        code: "custom",
        path: ["type"],
        message: "Library fill rules must be transforms",
      });
    }
    const hasKey = Boolean(body.transform_key);
    if (body.type === "transform" && !hasKey) {
      ctx.addIssue({
        code: "custom",
        path: ["transform_key"],
        message: "Required for transform rules",
      });
    }
    if (body.type !== "transform" && hasKey) {
      ctx.addIssue({
        code: "custom",
        path: ["transform_key"],
        message: "Only transform rules have a transform_key",
      });
    }
  });

/** `action` and `type` are fixed after creation: links depend on them. */
export const patchRuleBodySchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    description: z.string().max(2000).nullable().optional(),
    transform_key: z.string().min(1).max(100).optional(),
    default_params: jsonObjectSchema.optional(),
    applicable_types: z.array(dataTypeSchema).max(8).optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.description !== undefined ||
      value.transform_key !== undefined ||
      value.default_params !== undefined ||
      value.applicable_types !== undefined,
    { message: "At least one field is required" },
  );

export type RuleDto = z.infer<typeof ruleSchema>;
export type CreateRuleBody = z.infer<typeof createRuleBodySchema>;
export type PatchRuleBody = z.infer<typeof patchRuleBodySchema>;
export type RuleTypeName = z.infer<typeof ruleTypeSchema>;
