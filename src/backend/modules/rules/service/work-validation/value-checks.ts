/**
 * The library rules' checks on one cell (required, range, length, regex,
 * forbidden, unique). Pure — the duplicate counts "unique" needs are handed in.
 * Docs (Hebrew): docs/validation.md
 */
import "server-only";

import { comparableOf, type ConditionsV1 } from "@/modules/catalog/public";
import { isDeadEnd, type TableTree } from "@/modules/standards/public";

import type { ValidationCheckType, ValidationIssue } from "./types";

/** The checks a library rule runs (the system ones are not rules). */
export type RuleCheckType = Exclude<
  ValidationCheckType,
  "type" | "allowed" | "route"
>;

/** One `check` field rule, resolved to the work column it checks. */
export type ValidationCheck = {
  /**
   * The target table it checks; null when it is run on the rows with no
   * table yet (duplicates are then counted among those rows).
   */
  tableId: string | null;
  /** Work column (the field's physical name). */
  fieldKey: string;
  /** The field's data type: a date range compares dates. */
  dataType: string;
  ruleId: string;
  checkType: RuleCheckType;
  severity: ValidationIssue["severity"];
  params: Record<string, unknown>;
  conditions: ConditionsV1;
};

/** How many rows of the check's table hold this (trimmed) value. */
export type DuplicateLookup = (check: ValidationCheck, value: string) => number;

export type RowToCheck = {
  target_table_id: string | null;
  fields: Record<string, string | null>;
  /** Raw columns by source name, for conditions on `raw:<name>`. */
  raw?: Record<string, string | null>;
};

type Failure = Pick<ValidationIssue, "reason" | "limit" | "count">;

/** Written in an empty cell, these still mean "no value" to "required". */
const NONE_VALUES = new Set(["none", "null", "n/a"]);

/** Longest value kept on an issue; enough to show, small to store. */
export const MAX_ISSUE_VALUE = 200;

function numberParam(params: Record<string, unknown>, key: string) {
  const value = params[key];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

/**
 * A value as conditions order it (catalog `comparableOf`): a number, or a
 * date with a time without a zone read as UTC; undefined for another kind.
 */
function orderedAt(raw: string, isDate: boolean): number | undefined {
  const value = comparableOf(raw);
  return value?.kind === (isDate ? "date" : "number") ? value.at : undefined;
}

/** A range bound as a number: a number, or text that reads as one. */
function boundOf(raw: unknown, isDate: boolean): number | undefined {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : undefined;
  if (typeof raw !== "string" || raw.trim() === "") return undefined;
  return orderedAt(raw, isDate);
}

/** Limits are inclusive. A date compares as a date; a bad date is the type check's. */
function checkRange(
  value: string,
  check: Pick<ValidationCheck, "params" | "dataType">,
): Failure | null {
  const isDate = check.dataType === "date";
  const n = orderedAt(value, isDate);
  if (n === undefined) return isDate ? null : { reason: "not_number" };
  const { params } = check;
  const min = boundOf(params.min, isDate);
  const max = boundOf(params.max, isDate);
  if (min !== undefined && n < min) {
    return { reason: "too_small", limit: params.min as number | string };
  }
  if (max !== undefined && n > max) {
    return { reason: "too_big", limit: params.max as number | string };
  }
  return null;
}

function checkLength(
  value: string,
  params: Record<string, unknown>,
): Failure | null {
  const length = [...value].length;
  const min = numberParam(params, "min_length");
  const max = numberParam(params, "max_length");
  if (min !== undefined && length < min) {
    return { reason: "too_short", limit: min };
  }
  if (max !== undefined && length > max) {
    return { reason: "too_long", limit: max };
  }
  return null;
}

const patternCache = new Map<string, RegExp | null>();

/** The whole value must match; `flags` (e.g. "i") come from the field rule. */
function compiledPattern(pattern: string, flags: string): RegExp | null {
  const allFlags = [...new Set(`${flags}u`)].join("");
  const key = `${allFlags}\u0000${pattern}`;
  if (!patternCache.has(key)) {
    let compiled: RegExp | null = null;
    try {
      compiled = new RegExp(`^(?:${pattern})$`, allFlags);
    } catch {
      compiled = null;
    }
    patternCache.set(key, compiled);
  }
  return patternCache.get(key) ?? null;
}

function checkRegex(
  value: string,
  params: Record<string, unknown>,
): Failure | null {
  const pattern = typeof params.pattern === "string" ? params.pattern : "";
  const flags = typeof params.flags === "string" ? params.flags : "";
  const compiled = pattern ? compiledPattern(pattern, flags) : null;
  // A pattern that cannot run (saved before checks existed) checks nothing.
  if (!compiled || compiled.test(value)) return null;
  const hint =
    typeof params.pattern_hint === "string" && params.pattern_hint
      ? params.pattern_hint
      : pattern;
  return { reason: "no_match", limit: hint };
}

function checkForbidden(
  value: string,
  params: Record<string, unknown>,
): Failure | null {
  const values = Array.isArray(params.values) ? params.values : [];
  const needle = value.toLowerCase();
  const isForbidden = values.some(
    (v) => typeof v === "string" && v.trim().toLowerCase() === needle,
  );
  return isForbidden ? { reason: "forbidden" } : null;
}

/** What one check says about a non-empty value; null when it passes. */
function checkValue(
  check: ValidationCheck,
  value: string,
  duplicates: DuplicateLookup,
): Failure | null {
  switch (check.checkType) {
    case "range":
      return checkRange(value, check);
    case "length":
      return checkLength(value, check.params);
    case "regex":
      return checkRegex(value, check.params);
    case "forbidden":
      return checkForbidden(value, check.params);
    case "unique": {
      const count = duplicates(check, value);
      return count > 1 ? { reason: "duplicate", count } : null;
    }
    // "required" is decided before (empty cells); transforms never run here.
    case "required":
    case "transform":
      return null;
  }
}

function isNoValue(value: string): boolean {
  return value === "" || NONE_VALUES.has(value.toLowerCase());
}

/** A failed check, as stored on the row. */
function toIssue(
  check: ValidationCheck,
  value: string,
  failure: Failure,
): ValidationIssue {
  const message =
    typeof check.params.message === "string" && check.params.message.trim()
      ? check.params.message.trim()
      : undefined;
  return {
    field: check.fieldKey,
    rule_id: check.ruleId,
    check: check.checkType,
    severity: check.severity,
    ...failure,
    ...(value === "" ? {} : { value: value.slice(0, MAX_ISSUE_VALUE) }),
    ...(message ? { message } : {}),
  };
}

/**
 * One check on one cell: an empty cell fails "required" only — unless it is
 * a hierarchy level the chosen parent has no values for, which stays empty.
 */
export function runCheck(
  check: ValidationCheck,
  row: RowToCheck,
  input: { duplicates: DuplicateLookup; tree: TableTree | undefined },
): ValidationIssue | null {
  const value = (row.fields[check.fieldKey] ?? "").trim();
  const { duplicates, tree } = input;
  if (check.checkType === "required") {
    if (!isNoValue(value)) return null;
    if (tree && isDeadEnd(tree, check.fieldKey, row.fields)) return null;
    return toIssue(check, value, { reason: "empty" });
  }
  if (value === "") return null;
  const failure = checkValue(check, value, duplicates);
  return failure ? toIssue(check, value, failure) : null;
}
