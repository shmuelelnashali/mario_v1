/**
 * ConditionsV1 evaluation (TS) and SQL compilation.
 */

import "server-only";

import { ValidationError } from "@/core/errors";

import {
  betweenOf,
  comparableOf,
  conditionsV1Schema,
  ORDER_OPS,
  type Comparable,
  type ConditionsV1,
} from "../schemas";

export type ConditionRow = Record<string, string | null | undefined>;

type Atom = ConditionsV1[number];

function zodOrValidation<T>(
  result:
    | { success: true; data: T }
    | {
        success: false;
        error: { issues: Array<{ path: PropertyKey[]; message: string }> };
      },
): T {
  if (result.success) {
    return result.data;
  }
  throw new ValidationError(
    "Validation failed",
    result.error.issues.map((issue) => ({
      path: issue.path.length > 0 ? issue.path.map(String).join(".") : "(root)",
      message: issue.message,
    })),
  );
}

export function parseConditionsV1(value: unknown): ConditionsV1 {
  return zodOrValidation(conditionsV1Schema.safeParse(value));
}

/**
 * Conditions another module stores (field rules, table routes): its own
 * schema checks the shape; this checks what only this module knows — an
 * order value must be a number or a date. 422 on `conditions.<i>.value`.
 */
export function assertConditionValues(value: unknown): void {
  const result = conditionsV1Schema.safeParse(value);
  if (result.success) return;
  throw new ValidationError(
    "Validation failed",
    result.error.issues.map((issue) => ({
      path: ["conditions", ...issue.path].map(String).join("."),
      message: issue.message,
    })),
  );
}

export function nextRowVersion(current: number): number {
  return current + 1;
}

function normalize(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function splitOneOf(value: string | undefined): string[] {
  return (value ?? "")
    .split("|")
    .map((part) => normalize(part))
    .filter(Boolean);
}

function matchEquality(op: Atom["op"], left: string, right: string): boolean {
  if (op === "equals") return left === right;
  if (op === "not_equals") return left !== right;
  return false;
}

function matchContains(op: Atom["op"], left: string, right: string): boolean {
  if (op === "contains") return right !== "" && left.includes(right);
  if (op === "not_contains") return right === "" || !left.includes(right);
  return false;
}

function matchMembership(
  op: Atom["op"],
  left: string,
  parts: string[],
): boolean {
  if (op === "one_of") return parts.includes(left);
  if (op === "not_one_of") return !parts.includes(left);
  return false;
}

/**
 * gt / gte / lt / lte / between: the row's value is ordered against the
 * condition's only when both are numbers, or both dates. A value of another
 * kind (or empty) never matches, so "not a number" is not "less than 5".
 */
const ORDERS: Record<string, (left: number, right: number) => boolean> = {
  gt: (left, right) => left > right,
  gte: (left, right) => left >= right,
  lt: (left, right) => left < right,
  lte: (left, right) => left <= right,
};

function matchBetween(value: string | undefined, left: Comparable): boolean {
  const bounds = betweenOf(value);
  return (
    bounds !== null &&
    bounds.min.kind === left.kind &&
    left.at >= bounds.min.at &&
    left.at <= bounds.max.at
  );
}

function matchOrder(atom: Atom, raw: string | null | undefined): boolean {
  const left = comparableOf(raw);
  if (!left) return false;
  if (atom.op === "between") return matchBetween(atom.value, left);
  const right = comparableOf(atom.value);
  const order = ORDERS[atom.op];
  return Boolean(
    right && order && right.kind === left.kind && order(left.at, right.at),
  );
}

const ORDER_OP_SET = new Set<string>(ORDER_OPS);

function atomMatches(atom: Atom, row: ConditionRow): boolean {
  if (ORDER_OP_SET.has(atom.op)) return matchOrder(atom, row[atom.on]);
  const left = normalize(row[atom.on]);
  const right = normalize(atom.value);
  if (atom.op === "is_empty") return left === "";
  if (atom.op === "not_empty") return left !== "";
  if (atom.op === "equals" || atom.op === "not_equals") {
    return matchEquality(atom.op, left, right);
  }
  if (atom.op === "contains" || atom.op === "not_contains") {
    return matchContains(atom.op, left, right);
  }
  if (atom.op === "one_of" || atom.op === "not_one_of") {
    return matchMembership(atom.op, left, splitOneOf(atom.value));
  }
  return false;
}

function groupAtoms(conditions: ConditionsV1): Map<number, ConditionsV1> {
  const groups = new Map<number, ConditionsV1>();
  for (const atom of conditions) {
    const grp = atom.grp ?? 0;
    const list = groups.get(grp) ?? [];
    list.push(atom);
    groups.set(grp, list);
  }
  return groups;
}

/** Same grp = AND; different grp = OR. Empty conditions match all rows. */
export function evaluateConditions(
  row: ConditionRow,
  conditions: ConditionsV1,
): boolean {
  if (conditions.length === 0) return true;
  for (const atoms of groupAtoms(conditions).values()) {
    if (atoms.every((atom) => atomMatches(atom, row))) return true;
  }
  return false;
}

export type CompiledConditions = {
  sql: string;
  params: unknown[];
};

function pushParam(params: unknown[], value: unknown): string {
  params.push(value);
  return `$${params.length}`;
}

function sqlCompare(input: {
  op: "equals" | "not_equals" | "contains" | "not_contains";
  col: string;
  atom: Atom;
  params: unknown[];
}): string {
  const { op, col, atom, params } = input;
  if (op === "equals") {
    return `${col} = ${pushParam(params, normalize(atom.value))}`;
  }
  if (op === "not_equals") {
    return `${col} <> ${pushParam(params, normalize(atom.value))}`;
  }
  if ((atom.value ?? "").trim() === "") {
    return op === "contains" ? "false" : "true";
  }
  const pattern = `%${normalize(atom.value)}%`;
  if (op === "contains") {
    return `${col} LIKE ${pushParam(params, pattern)}`;
  }
  return `${col} NOT LIKE ${pushParam(params, pattern)}`;
}

function sqlMembership(input: {
  op: "one_of" | "not_one_of";
  col: string;
  atom: Atom;
  params: unknown[];
}): string {
  const { op, col, atom, params } = input;
  const parts = splitOneOf(atom.value);
  if (parts.length === 0) return op === "one_of" ? "false" : "true";
  const placeholder = pushParam(params, parts);
  if (op === "one_of") return `${col} = ANY(${placeholder}::text[])`;
  return `${col} <> ALL(${placeholder}::text[])`;
}

const SQL_NUMBER = "'^[-+]?([0-9]+\\.?[0-9]*|\\.[0-9]+)([eE][-+]?[0-9]+)?$'";
/** Same shape as `DATE_TEXT` in ../schemas: a zone only after a time. */
const SQL_DATE =
  "'^[0-9]{4}-[0-9]{2}-[0-9]{2}([T ]([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9](\\.[0-9]+)?)?([Zz]|[+-][0-9]{2}:?[0-9]{2})?)?$'";
const SQL_ZONE = "'([Zz]|[+-][0-9]{2}:?[0-9]{2})$'";

/**
 * A date in ms, in plain SQL (no helper function): the shape, then a real
 * month and day, and only then the cast — a CASE keeps that order, so a bad
 * value is NULL instead of an error. A time with no zone is UTC, as on the
 * TypeScript side, whatever the session's time zone.
 */
function sqlDateMs(raw: string): string {
  const year = `substr(${raw}, 1, 4)::int`;
  const month = `substr(${raw}, 6, 2)::int`;
  const day = `substr(${raw}, 9, 2)::int`;
  const lastDay = `extract(day FROM make_date(${year}, ${month}, 1) + interval '1 month - 1 day')`;
  const at = `CASE WHEN ${raw} ~ ${SQL_ZONE} THEN ${raw}::timestamptz ELSE ${raw}::timestamp AT TIME ZONE 'UTC' END`;
  return `(CASE WHEN ${raw} !~ ${SQL_DATE} THEN NULL WHEN ${month} NOT BETWEEN 1 AND 12 THEN NULL WHEN ${day} NOT BETWEEN 1 AND ${lastDay} THEN NULL ELSE extract(epoch FROM ${at}) * 1000 END)`;
}

/** The row's value as the condition's kind, in SQL; NULL when it is not one. */
function sqlOrdered(raw: string, kind: Comparable["kind"]): string {
  if (kind === "number") {
    return `(CASE WHEN ${raw} ~ ${SQL_NUMBER} THEN ${raw}::numeric END)`;
  }
  return sqlDateMs(raw);
}

const SQL_ORDER = { gt: ">", gte: ">=", lt: "<", lte: "<=" } as const;

function sqlOrder(atom: Atom, raw: string, params: unknown[]): string {
  if (atom.op === "between") {
    const bounds = betweenOf(atom.value);
    if (!bounds) return "false";
    const left = sqlOrdered(raw, bounds.min.kind);
    return `coalesce(${left} BETWEEN ${pushParam(params, bounds.min.at)}::numeric AND ${pushParam(params, bounds.max.at)}::numeric, false)`;
  }
  const right = comparableOf(atom.value);
  const op = SQL_ORDER[atom.op as keyof typeof SQL_ORDER];
  if (!right || !op) return "false";
  const left = sqlOrdered(raw, right.kind);
  return `coalesce(${left} ${op} ${pushParam(params, right.at)}::numeric, false)`;
}

function sqlAtom(
  atom: Atom,
  params: unknown[],
  columnExpr: (on: string) => string,
): string {
  const raw = `btrim(coalesce(${columnExpr(atom.on)}, ''))`;
  if (ORDER_OP_SET.has(atom.op)) return sqlOrder(atom, raw, params);
  const col = `lower(${raw})`;
  if (atom.op === "is_empty") return `${col} = ''`;
  if (atom.op === "not_empty") return `${col} <> ''`;
  if (
    atom.op === "equals" ||
    atom.op === "not_equals" ||
    atom.op === "contains" ||
    atom.op === "not_contains"
  ) {
    return sqlCompare({ op: atom.op, col, atom, params });
  }
  if (atom.op === "one_of" || atom.op === "not_one_of") {
    return sqlMembership({ op: atom.op, col, atom, params });
  }
  return "false";
}

/**
 * Compile ConditionsV1 to a SQL boolean expression.
 * `columnExpr` maps `on` keys to SQL expressions (quoted identifiers).
 */
export function compileConditionsToSql(
  conditions: ConditionsV1,
  columnExpr: (on: string) => string = (on) => `"${on.replaceAll('"', "")}"`,
): CompiledConditions {
  if (conditions.length === 0) {
    return { sql: "true", params: [] };
  }
  const params: unknown[] = [];
  const ors = [...groupAtoms(conditions).values()].map((atoms) => {
    const ands = atoms.map((atom) => sqlAtom(atom, params, columnExpr));
    return `(${ands.join(" AND ")})`;
  });
  return { sql: `(${ors.join(" OR ")})`, params };
}
