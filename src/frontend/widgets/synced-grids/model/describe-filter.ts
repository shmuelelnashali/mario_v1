import type { ColumnFilter } from "@/entities/dataset";
import { copy } from "@/shared/copy";

const text = copy.processing.filterBar;

type Condition = Exclude<ColumnFilter, { operator: unknown }>;

/** Operations that compare against no value: the operator is the sentence. */
const NO_VALUE = new Set(["blank", "notBlank"]);

function shown(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === ""
    ? text.emptyValue
    : String(value);
}

/**
 * One condition in words, e.g. `מכיל סבא`. The operator is spelled out, not a
 * symbol: "מכיל" and "מתחיל ב" have no glyph, and a chip that reads as a
 * sentence needs no legend. Null for AG Grid's "empty" (nothing chosen yet).
 */
function describeCondition(condition: Condition): string | null {
  const type = condition.type ?? "equals";
  if (type === "empty") {
    return null;
  }
  const label = text.operators[type];
  if (NO_VALUE.has(type)) {
    return label;
  }
  if (condition.filterType === "number" && type === "inRange") {
    return `${label} ${shown(condition.filter)} — ${shown(condition.filterTo)}`;
  }
  return `${label} ${shown(condition.filter)}`;
}

/**
 * A column's filter as the clauses of one sentence, with the join between
 * them (`וגם` / `או`). A pair reads as one chip, so "או" is visibly not
 * another condition.
 */
export function describeColumnFilter(filter: ColumnFilter): {
  clauses: string[];
  join: string;
} {
  if ("operator" in filter) {
    return {
      clauses: filter.conditions
        .map(describeCondition)
        .filter((clause) => clause !== null),
      join: filter.operator === "OR" ? text.or : text.and,
    };
  }
  const clause = describeCondition(filter);
  return { clauses: clause === null ? [] : [clause], join: text.and };
}
