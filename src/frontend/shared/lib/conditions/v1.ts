import { z } from "zod";

/**
 * Operators allowed by ConditionsV1. `shared` may not import generated code, so this mirrors the
 * OpenAPI contract; `entities/catalog/lib/conditions-contract.test.ts` fails on any drift.
 */
export const CONDITION_OPS = [
  "equals",
  "not_equals",
  "contains",
  "not_contains",
  "one_of",
  "not_one_of",
  "is_empty",
  "not_empty",
  "gt",
  "gte",
  "lt",
  "lte",
  "between",
] as const;

export type ConditionOp = (typeof CONDITION_OPS)[number];

export const MAX_CONDITIONS = 100;

export const conditionAtomSchema = z.object({
  on: z.string().min(1).max(100),
  op: z.enum(CONDITION_OPS),
  value: z.string().max(2000).optional(),
  grp: z.number().int().optional(),
});

export const conditionsV1Schema = z
  .array(conditionAtomSchema)
  .max(MAX_CONDITIONS);

export type ConditionAtom = z.infer<typeof conditionAtomSchema>;
export type ConditionsV1 = z.infer<typeof conditionsV1Schema>;

export function isValueLessOp(op: ConditionOp): boolean {
  return op === "is_empty" || op === "not_empty";
}

/** Ops that order values (numbers or dates) instead of comparing text. */
export function isOrderOp(op: ConditionOp): boolean {
  return (
    op === "gt" ||
    op === "gte" ||
    op === "lt" ||
    op === "lte" ||
    op === "between"
  );
}

/** `between` keeps its bounds as "min|max" (as one_of keeps its values). */
export function splitBetween(value: string | undefined): [string, string] {
  const [min = "", max = ""] = (value ?? "").split("|");
  return [min, max];
}

export function joinBetween(min: string, max: string): string {
  return `${min}|${max}`;
}

export type Comparable = { kind: "number" | "date"; at: number };

const NUMBER_TEXT = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
/** A date, maybe a time (00:00–23:59), and a zone only after a time. */
const DATE_TEXT =
  /^\d{4}-\d{2}-\d{2}(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:[Zz]|[+-]\d{2}:?\d{2})?)?$/;

/** The YYYY-MM-DD part names a real day (Date.parse turns 02-30 into 03-01). */
function isCalendarDay(text: string): boolean {
  const [year = 0, month = 0, day = 0] = text
    .slice(0, 10)
    .split("-")
    .map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * A value as the server orders it (catalog/schemas `comparableOf`): a number,
 * or a date, a time with no zone read as UTC. Null for anything else.
 */
export function comparableOf(raw: string): Comparable | null {
  const text = raw.trim();
  if (NUMBER_TEXT.test(text)) return { kind: "number", at: Number(text) };
  if (!DATE_TEXT.test(text) || !isCalendarDay(text)) return null;
  const iso = text.replace(" ", "T");
  const isLocalTime =
    iso.includes("T") && !/(?:[Zz]|[+-]\d{2}:?\d{2})$/.test(iso);
  const at = Date.parse(isLocalTime ? `${iso}Z` : iso);
  return Number.isFinite(at) ? { kind: "date", at } : null;
}

/**
 * Why an order condition's value would be refused, or null: the server
 * answers 422 for the same values. `notComparable`: no number or date;
 * `between`: not two of one kind, the first not after the second.
 */
export function conditionValueProblem(
  atom: Pick<ConditionAtom, "op" | "value">,
): "notComparable" | "between" | null {
  if (!isOrderOp(atom.op)) return null;
  if (atom.op !== "between") {
    return comparableOf(atom.value ?? "") ? null : "notComparable";
  }
  const [min, max] = splitBetween(atom.value).map(comparableOf);
  const isValid = min && max && min.kind === max.kind && min.at <= max.at;
  return isValid ? null : "between";
}

export function createEmptyCondition(): ConditionAtom {
  return { on: "", op: "equals", value: "" };
}
