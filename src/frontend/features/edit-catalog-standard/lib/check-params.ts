/**
 * A check's params as the field rule card holds them (text per param key):
 * what is still missing before the check can do anything, and a sample
 * failure to preview the message the processing grid will show.
 * Docs (Hebrew): docs/validation.md
 */
import type { ValidationIssue } from "@/entities/dataset";
import { copy } from "@/shared/copy";
import { comparableOf } from "@/shared/lib/conditions";

/** Param text by key (`min`, `max`, `pattern`, `values`…), as edited. */
type ParamTexts = Readonly<Record<string, string>>;

const missingCopy = copy.rules.link.paramsMissing;

function text(values: ParamTexts, key: string): string {
  return (values[key] ?? "").trim();
}

function numberOf(values: ParamTexts, key: string): number | undefined {
  const raw = text(values, key);
  if (raw === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function boundsProblem(
  values: ParamTexts,
  keys: { min: string; max: string },
  messages: { empty: string; order: string },
): string | null {
  const min = numberOf(values, keys.min);
  const max = numberOf(values, keys.max);
  if (min === undefined && max === undefined) return messages.empty;
  if (min !== undefined && max !== undefined && min > max) {
    return messages.order;
  }
  return null;
}

/** A date bound as the checks read it (a time with no zone is UTC), in ms. */
function dateOf(values: ParamTexts, key: string): number | null | undefined {
  const raw = text(values, key);
  if (raw === "") return undefined;
  const value = comparableOf(raw);
  return value?.kind === "date" ? value.at : null;
}

/** A date range: at least one bound, each a real date, start not after end. */
function dateBoundsProblem(values: ParamTexts): string | null {
  const min = dateOf(values, "min");
  const max = dateOf(values, "max");
  if (min === undefined && max === undefined) return missingCopy.rangeDate;
  if (min === null || max === null) return missingCopy.rangeDateInvalid;
  if (min !== undefined && max !== undefined && min > max) {
    return missingCopy.rangeDateOrder;
  }
  return null;
}

/** Compiles the way the checks run it: the whole value, unicode. */
function isValidPattern(pattern: string): boolean {
  if (pattern === "") return false;
  try {
    new RegExp(`^(?:${pattern})$`, "u");
    return true;
  } catch {
    return false;
  }
}

/**
 * What the author still has to fill, in Hebrew; null when the check is
 * complete. The server keeps a check attached without limits (it is attached
 * first and filled in its card), so this is what tells the author it checks
 * nothing yet.
 */
export function checkParamsProblem(
  checkType: string,
  values: ParamTexts,
  /** The field's data type: a date field's range takes dates. */
  dataType = "",
): string | null {
  switch (checkType) {
    case "range":
      if (dataType === "date") return dateBoundsProblem(values);
      return boundsProblem(
        values,
        { min: "min", max: "max" },
        { empty: missingCopy.range, order: missingCopy.rangeOrder },
      );
    case "length":
      return boundsProblem(
        values,
        { min: "min_length", max: "max_length" },
        { empty: missingCopy.length, order: missingCopy.lengthOrder },
      );
    case "regex":
      return isValidPattern(text(values, "pattern")) ? null : missingCopy.regex;
    case "forbidden":
      return text(values, "values") === "" ? missingCopy.forbidden : null;
    default:
      return null;
  }
}

type Sample = Pick<ValidationIssue, "reason" | "value" | "limit" | "count">;

function boundSample(
  values: ParamTexts,
  keys: { min: string; max: string },
  shape: (bound: number, isMax: boolean) => Sample,
): Sample | null {
  const max = numberOf(values, keys.max);
  if (max !== undefined) return shape(max, true);
  const min = numberOf(values, keys.min);
  return min === undefined ? null : shape(min, false);
}

function rangeSample(values: ParamTexts): Sample | null {
  return boundSample(values, { min: "min", max: "max" }, (bound, isMax) => ({
    reason: isMax ? "too_big" : "too_small",
    value: String(isMax ? bound + 1 : bound - 1),
    limit: bound,
  }));
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** A day past the end (or before the start), in the bound's own format. */
function dateRangeSample(values: ParamTexts): Sample | null {
  const isMax = text(values, "max") !== "";
  const bound = text(values, isMax ? "max" : "min");
  const at = dateOf(values, isMax ? "max" : "min");
  if (!bound || typeof at !== "number") return null;
  const sample = new Date(at + (isMax ? DAY_MS : -DAY_MS)).toISOString();
  return {
    reason: isMax ? "too_big" : "too_small",
    value: sample.slice(0, bound.includes("T") ? 16 : 10),
    limit: bound,
  };
}

function lengthSample(values: ParamTexts): Sample | null {
  return boundSample(
    values,
    { min: "min_length", max: "max_length" },
    (bound, isMax) => ({
      reason: isMax ? "too_long" : "too_short",
      value: "x".repeat(Math.max(1, isMax ? bound + 1 : bound - 1)),
      limit: bound,
    }),
  );
}

function regexSample(values: ParamTexts): Sample | null {
  const pattern = text(values, "pattern");
  if (!pattern) return null;
  return {
    reason: "no_match",
    value: "abc",
    limit: text(values, "pattern_hint") || pattern,
  };
}

function forbiddenSample(values: ParamTexts): Sample | null {
  const first = (values.values ?? "")
    .split("\n")
    .map((value) => value.trim())
    .find(Boolean);
  return first ? { reason: "forbidden", value: first } : null;
}

function sampleFor(
  checkType: string,
  values: ParamTexts,
  dataType: string,
): Sample | null {
  switch (checkType) {
    case "required":
      return { reason: "empty" };
    case "range":
      return dataType === "date"
        ? dateRangeSample(values)
        : rangeSample(values);
    case "length":
      return lengthSample(values);
    case "regex":
      return regexSample(values);
    case "forbidden":
      return forbiddenSample(values);
    case "unique":
      return { reason: "duplicate", value: "123", count: 2 };
    default:
      return null;
  }
}

const PREVIEW_CHECKS = new Set<ValidationIssue["check"]>([
  "required",
  "range",
  "length",
  "regex",
  "forbidden",
  "unique",
]);

function isPreviewCheck(type: string): type is ValidationIssue["check"] {
  return PREVIEW_CHECKS.has(type as ValidationIssue["check"]);
}

/** A failure of this check, to preview its message; null until it can fail. */
export function previewIssue(input: {
  checkType: string;
  severity: ValidationIssue["severity"];
  values: ParamTexts;
  dataType?: string;
}): ValidationIssue | null {
  if (!isPreviewCheck(input.checkType)) return null;
  const sample = sampleFor(input.checkType, input.values, input.dataType ?? "");
  if (!sample) return null;
  const message = text(input.values, "message");
  return {
    field: "",
    check: input.checkType,
    severity: input.severity,
    ...sample,
    ...(message ? { message } : {}),
  };
}
