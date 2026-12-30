import "server-only";

import { ZodError } from "zod";

import { ValidationError } from "@/core/errors";
import { comparableOf } from "@/modules/catalog/public";
import {
  getTransformItem,
  parseTransformParams,
} from "@/modules/processing/public";
import type { TransformKey } from "@/modules/processing/public";
import {
  castKind,
  isValidValueForType,
  type TableFieldRef,
} from "@/modules/standards/public";

import * as repository from "../repository";
import type { FieldRuleRow, RuleRow, RuleType } from "../repository";
import {
  forbiddenParamsSchema,
  inlineFillParamsSchemas,
  isInlineFillSource,
  lengthParamsSchema,
  rangeParamsSchema,
  regexParamsSchema,
  requiredParamsSchema,
  uniqueParamsSchema,
  type DataTypeName,
} from "../schemas";

const ALL_TYPES: DataTypeName[] = [
  "text",
  "short",
  "long",
  "double",
  "date",
  "guid",
  "bool",
  "wkt",
];
const ORDERED_TYPES: DataTypeName[] = ["short", "long", "double", "date"];
const TEXT_TYPES: DataTypeName[] = ["text", "guid"];

type FieldType = Pick<TableFieldRef, "data_type" | "type_params">;

function fail(path: string, message: string): never {
  throw new ValidationError(message, [{ path, message }]);
}

function zodFailure(prefix: string, error: ZodError): never {
  throw new ValidationError(
    "Invalid params",
    error.issues.map((issue) => ({
      path: [prefix, ...issue.path].join("."),
      message: issue.message,
    })),
  );
}

/** Field types a transform's output can be written to. */
function fillTypesFor(transformKey: string): DataTypeName[] {
  const item = getTransformItem(transformKey);
  if (!item) return [];
  return ALL_TYPES.filter((type) => {
    if (castKind(item.output_type, type) === "never") return false;
    return item.output_type !== "bool" || type === "bool" || type === "text";
  });
}

/** The types each check fits when the author does not pick them. */
const CHECK_TYPES: Record<Exclude<RuleType, "transform">, DataTypeName[]> = {
  required: ALL_TYPES,
  range: ORDERED_TYPES,
  regex: TEXT_TYPES,
  length: ["text"],
  forbidden: ["text", "short", "long", "double"],
  // A bool or geometry value is not one a row can own alone.
  unique: ALL_TYPES.filter((type) => type !== "bool" && type !== "wkt"),
};

/** Field types a rule fits when the author does not pick them. */
export function defaultApplicableTypes(input: {
  action: RuleRow["action"];
  type: RuleType;
  transformKey: string | null;
}): DataTypeName[] {
  if (input.type !== "transform") return CHECK_TYPES[input.type];
  if (!input.transformKey) return [];
  if (input.action === "fill") return fillTypesFor(input.transformKey);
  return getTransformItem(input.transformKey)?.input_types ?? [];
}

export function assertKnownTransform(transformKey: string): void {
  if (!getTransformItem(transformKey)) {
    fail("transform_key", "Not in the transform catalog");
  }
}

/** A check rule must list the field's data type. */
export function assertCheckFitsField(
  rule: Pick<RuleRow, "applicable_types">,
  field: Pick<TableFieldRef, "data_type">,
): void {
  if (!rule.applicable_types.includes(field.data_type)) {
    fail(
      "table_field_id",
      `data_type ${field.data_type} is not in applicable_types`,
    );
  }
}

function assertBoolOutputField(field: FieldType): void {
  if (field.data_type === "bool" || field.data_type === "text") return;
  fail(
    "table_field_id",
    `Field data_type ${field.data_type} is not allowed for bool output`,
  );
}

function assertValueFitsField(
  sourceKind: "fixed" | "list_value",
  params: Record<string, unknown>,
  field: FieldType,
): void {
  const value = sourceKind === "fixed" ? params.value : params.code;
  if (!isValidValueForType(value, field.data_type, field.type_params)) {
    fail("params", `Value is invalid for field data_type ${field.data_type}`);
  }
}

function assertTransformOutputFits(
  rule: Pick<RuleRow, "transform_key"> | null,
  field: FieldType,
): void {
  const key = rule?.transform_key;
  if (!key) fail("rule_id", "Rule has no transform_key");
  if (!fillTypesFor(key).includes(field.data_type)) {
    fail(
      "table_field_id",
      `Transform output cannot be written to ${field.data_type}`,
    );
  }
}

/** The value a fill would write must be writable to the field's type. */
export function assertFillFitsField(
  input: {
    sourceKind: NonNullable<FieldRuleRow["source_kind"]>;
    params: Record<string, unknown>;
    rule: Pick<RuleRow, "transform_key"> | null;
  },
  field: FieldType,
): void {
  const { sourceKind, params, rule } = input;
  if (sourceKind === "bool") assertBoolOutputField(field);
  else if (sourceKind === "fixed" || sourceKind === "list_value") {
    assertValueFitsField(sourceKind, params, field);
  } else if (sourceKind === "rule") assertTransformOutputFits(rule, field);
}

function assertTransformParams(
  key: string,
  merged: Record<string, unknown>,
): void {
  try {
    parseTransformParams(key as TransformKey, merged);
  } catch (error) {
    if (error instanceof ZodError) zodFailure("params", error);
    throw error;
  }
}

function assertFillParams(input: {
  sourceKind: FieldRuleRow["source_kind"];
  rule: RuleRow | null;
  params: Record<string, unknown>;
}): void {
  const { sourceKind, rule, params } = input;
  if (sourceKind && isInlineFillSource(sourceKind)) {
    const parsed = inlineFillParamsSchemas[sourceKind].safeParse(params);
    if (!parsed.success) zodFailure("params", parsed.error);
    return;
  }
  if (rule?.transform_key) {
    assertTransformParams(rule.transform_key, {
      ...rule.default_params,
      ...params,
    });
  }
}

function assertRangeParams(merged: Record<string, unknown>): void {
  const parsed = rangeParamsSchema.safeParse(merged);
  if (!parsed.success) zodFailure("params", parsed.error);
  const { min, max } = parsed.data;
  if (typeof min === "number" && typeof max === "number" && min > max) {
    fail("params.min", "min must not exceed max");
  }
}

function assertRegexParams(merged: Record<string, unknown>): void {
  const parsed = regexParamsSchema.safeParse(merged);
  if (!parsed.success) zodFailure("params", parsed.error);
  if (!isValidPattern(parsed.data.pattern, parsed.data.flags)) {
    fail("params.pattern", "Not a valid regular expression");
  }
}

/** Whether a pattern compiles as the checks run it: whole value, unicode. */
export function isValidPattern(pattern: string, flags = ""): boolean {
  try {
    new RegExp(`^(?:${pattern})$`, [...new Set(`${flags}u`)].join(""));
    return true;
  } catch {
    return false;
  }
}

/**
 * A range's bounds as its field compares them: dates (`YYYY-MM-DD`, with a
 * time when the field keeps one) for a date field, numbers otherwise; min
 * not above max. The library rule's defaults count, under the link's params.
 */
export function assertRangeFitsField(
  rule: Pick<RuleRow, "type" | "default_params">,
  params: Record<string, unknown>,
  field: Pick<TableFieldRef, "data_type">,
): void {
  if (rule.type !== "range") return;
  const merged = { ...rule.default_params, ...params };
  const kind = field.data_type === "date" ? "date" : "number";
  const min = rangeBoundAt(merged.min, kind, "min");
  const max = rangeBoundAt(merged.max, kind, "max");
  if (min !== undefined && max !== undefined && min > max) {
    fail("params.min", "min must not exceed max");
  }
}

/** One range bound as its field's kind, in order units; undefined when unset. */
function rangeBoundAt(
  raw: unknown,
  kind: "number" | "date",
  key: "min" | "max",
): number | undefined {
  if (raw === undefined) return undefined;
  const bound = comparableOf(
    typeof raw === "number" || typeof raw === "string" ? String(raw) : "",
  );
  if (bound?.kind !== kind) {
    fail(
      `params.${key}`,
      kind === "date" ? "Needs a date (YYYY-MM-DD)" : "Needs a number",
    );
  }
  return bound.at;
}

/** Params that only need their shape checked. */
const SHAPE_ONLY_PARAMS = {
  required: requiredParamsSchema,
  unique: uniqueParamsSchema,
  length: lengthParamsSchema,
  forbidden: forbiddenParamsSchema,
} as const;

function hasShapeOnlyParams(
  type: string,
): type is keyof typeof SHAPE_ONLY_PARAMS {
  return Object.hasOwn(SHAPE_ONLY_PARAMS, type);
}

function assertCheckParams(
  rule: RuleRow | null,
  params: Record<string, unknown>,
): void {
  if (!rule) return;
  const merged = { ...rule.default_params, ...params };
  if (rule.type === "range") assertRangeParams(merged);
  else if (rule.type === "regex") assertRegexParams(merged);
  else if (hasShapeOnlyParams(rule.type)) {
    const parsed = SHAPE_ONLY_PARAMS[rule.type].safeParse(merged);
    if (!parsed.success) zodFailure("params", parsed.error);
  } else if (rule.type === "transform" && rule.transform_key) {
    assertTransformParams(rule.transform_key, merged);
  }
}

/** Validate a link's params against its source / rule. Rule defaults apply underneath. */
export function assertFieldRuleParams(input: {
  action: FieldRuleRow["action"];
  sourceKind: FieldRuleRow["source_kind"];
  rule: RuleRow | null;
  params: Record<string, unknown>;
}): void {
  if (input.action === "fill") assertFillParams(input);
  else assertCheckParams(input.rule, input.params);
}

export type FieldRuleTypeIssue = { path: string; message: string };

/** Links of a field that no longer fit its new data type. */
export async function listFieldRuleIssuesForFieldType(input: {
  catalogId: string;
  tableFieldId: string;
  dataType: TableFieldRef["data_type"];
  typeParams: TableFieldRef["type_params"];
}): Promise<FieldRuleTypeIssue[]> {
  const links = await repository.listFieldRulesForCatalog({
    catalogId: input.catalogId,
    tableFieldId: input.tableFieldId,
  });
  const field = { data_type: input.dataType, type_params: input.typeParams };
  const issues: FieldRuleTypeIssue[] = [];
  for (const link of links) {
    const rule = link.rule_id
      ? await repository.findRuleById(link.rule_id)
      : null;
    try {
      if (link.action === "check" && rule) {
        assertCheckFitsField(rule, field);
        assertRangeFitsField(rule, link.params, field);
      }
      if (link.action === "fill" && link.source_kind) {
        assertFillFitsField(
          { sourceKind: link.source_kind, params: link.params, rule },
          field,
        );
      }
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      issues.push({
        path: `field_rules.${link.id}`,
        message: `${rule ? `Rule ${rule.name}: ` : ""}${error.message}`,
      });
    }
  }
  return issues;
}
