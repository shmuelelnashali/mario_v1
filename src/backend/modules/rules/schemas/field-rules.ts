/**
 * HTTP/API Zod DTOs for field rules (fill / check links) — OpenAPI source.
 * No server-only.
 */

import { z } from "zod";

import { inlineFillParamsSchemas, isInlineFillSource } from "./params";
import {
  conditionsV1Schema,
  jsonObjectSchema,
  ruleActionSchema,
  timestampSchema,
} from "./shared";

const fillSourceKindSchema = z.enum([
  "rule",
  "fixed",
  "list_value",
  "field",
  "raw_field",
  "bool",
]);
const fillWriteModeSchema = z.enum(["only_empty", "overwrite"]);
const checkSeveritySchema = z.enum(["error", "warning"]);

export const fieldRuleSchema = z.object({
  id: z.string(),
  catalog_id: z.string(),
  table_field_id: z.string(),
  action: ruleActionSchema,
  rule_id: z.string().nullable(),
  source_kind: fillSourceKindSchema.nullable(),
  params: jsonObjectSchema,
  conditions: conditionsV1Schema,
  rank: z.number().int(),
  write_mode: fillWriteModeSchema.nullable(),
  severity: checkSeveritySchema.nullable(),
  is_active: z.boolean(),
  row_version: z.number().int(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

export const fieldRuleListResponseSchema = z.object({
  items: z.array(fieldRuleSchema),
});

const createFieldRuleShape = z.object({
  table_field_id: z.string().min(1),
  action: ruleActionSchema,
  rule_id: z.string().min(1).nullable().optional(),
  source_kind: fillSourceKindSchema.nullable().optional(),
  params: jsonObjectSchema.optional(),
  conditions: conditionsV1Schema.optional(),
  rank: z.number().int().nonnegative().optional(),
  write_mode: fillWriteModeSchema.nullable().optional(),
  severity: checkSeveritySchema.nullable().optional(),
  is_active: z.boolean().optional(),
});

type CreateShape = z.infer<typeof createFieldRuleShape>;
type ShapeIssue = { path: (string | number)[]; message: string };

function at(path: string, message: string): ShapeIssue {
  return { path: [path], message };
}

function checkIssues(body: CreateShape): ShapeIssue[] {
  const issues: ShapeIssue[] = [];
  if (!body.rule_id) issues.push(at("rule_id", "Required for checks"));
  if (body.source_kind) issues.push(at("source_kind", "Only for fills"));
  if (body.write_mode) issues.push(at("write_mode", "Only for fills"));
  return issues;
}

function inlineParamIssues(body: CreateShape): ShapeIssue[] {
  if (!body.source_kind || !isInlineFillSource(body.source_kind)) return [];
  const parsed = inlineFillParamsSchemas[body.source_kind].safeParse(
    body.params ?? {},
  );
  if (parsed.success) return [];
  return parsed.error.issues.map((found) => ({
    path: ["params", ...found.path.map((part) => String(part))],
    message: found.message,
  }));
}

function fillIssues(body: CreateShape): ShapeIssue[] {
  if (!body.source_kind) return [at("source_kind", "Required for fills")];
  const issues: ShapeIssue[] = [];
  if (body.severity) issues.push(at("severity", "Only for checks"));
  const isRuleSource = body.source_kind === "rule";
  if (isRuleSource !== Boolean(body.rule_id)) {
    issues.push(
      at(
        "rule_id",
        isRuleSource
          ? "Required when source_kind is rule"
          : "Only when source_kind is rule",
      ),
    );
  }
  if (body.source_kind === "bool" && body.write_mode === "only_empty") {
    issues.push(at("write_mode", "Boolean output always overwrites"));
  }
  return [...issues, ...inlineParamIssues(body)];
}

export const createFieldRuleBodySchema = createFieldRuleShape.superRefine(
  (body, ctx) => {
    const issues =
      body.action === "check" ? checkIssues(body) : fillIssues(body);
    for (const issue of issues) {
      ctx.addIssue({ code: "custom", ...issue });
    }
  },
);

/** `action`, `table_field_id` and `source_kind` are fixed: delete and recreate to change them. */
export const patchFieldRuleBodySchema = z
  .object({
    rule_id: z.string().min(1).optional(),
    params: jsonObjectSchema.optional(),
    conditions: conditionsV1Schema.optional(),
    rank: z.number().int().nonnegative().optional(),
    write_mode: fillWriteModeSchema.optional(),
    severity: checkSeveritySchema.optional(),
    is_active: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.rule_id !== undefined ||
      value.params !== undefined ||
      value.conditions !== undefined ||
      value.rank !== undefined ||
      value.write_mode !== undefined ||
      value.severity !== undefined ||
      value.is_active !== undefined,
    { message: "At least one field is required" },
  );

export type FieldRuleDto = z.infer<typeof fieldRuleSchema>;
export type CreateFieldRuleBody = z.infer<typeof createFieldRuleBodySchema>;
export type PatchFieldRuleBody = z.infer<typeof patchFieldRuleBodySchema>;
export type FillSourceKind = z.infer<typeof fillSourceKindSchema>;
