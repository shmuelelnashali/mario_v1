import "server-only";

import {
  and,
  eq,
  gt,
  gte,
  ilike,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  not,
  or,
  sql,
} from "drizzle-orm";
import type { AnyColumn, SQL } from "drizzle-orm";

import { ValidationError } from "../errors";
import type {
  ColumnFilter,
  FilterCondition,
  FilterModel,
  NumberFilterCondition,
  NumberFilterOperation,
  TextFilterCondition,
  TextFilterOperation,
} from "./filter-model";

/**
 * A filterable column: a Drizzle column of a modeled table, or an SQL
 * expression for a dynamic staging column (built by core/physical, which owns
 * dynamic identifiers).
 */
type FilterTarget = AnyColumn | SQL;

/**
 * Closed list of filterable columns: the client sends column ids, never SQL
 * identifiers. Unknown ids are rejected.
 */
export type FilterColumns = Readonly<
  Record<string, { column: FilterTarget; kind: "text" | "number" }>
>;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

function isBlankText(column: SQL): SQL {
  return or(isNull(column), eq(column, "")) ?? sql`false`;
}

function nullOr(column: SQL, condition: SQL): SQL {
  return or(isNull(column), condition) ?? condition;
}

// Text matching is case-insensitive, like AG Grid's default text filter.
const textCompilers: Record<
  TextFilterOperation,
  (column: SQL, filter: string) => SQL | undefined
> = {
  empty: () => undefined,
  blank: (column) => isBlankText(column),
  notBlank: (column) => not(isBlankText(column)),
  equals: (column, filter) => ilike(column, escapeLike(filter)),
  notEqual: (column, filter) =>
    nullOr(column, not(ilike(column, escapeLike(filter)))),
  contains: (column, filter) => ilike(column, `%${escapeLike(filter)}%`),
  notContains: (column, filter) =>
    nullOr(column, not(ilike(column, `%${escapeLike(filter)}%`))),
  startsWith: (column, filter) => ilike(column, `${escapeLike(filter)}%`),
  endsWith: (column, filter) => ilike(column, `%${escapeLike(filter)}`),
};

type NumberCompilerInput = { column: SQL; filter: number; to: number };

const numberCompilers: Record<
  NumberFilterOperation,
  (input: NumberCompilerInput) => SQL | undefined
> = {
  empty: () => undefined,
  blank: ({ column }) => isNull(column),
  notBlank: ({ column }) => isNotNull(column),
  equals: ({ column, filter }) => eq(column, filter),
  notEqual: ({ column, filter }) => nullOr(column, ne(column, filter)),
  lessThan: ({ column, filter }) => lt(column, filter),
  lessThanOrEqual: ({ column, filter }) => lte(column, filter),
  greaterThan: ({ column, filter }) => gt(column, filter),
  greaterThanOrEqual: ({ column, filter }) => gte(column, filter),
  // AG Grid's default inRange excludes both ends.
  inRange: ({ column, filter, to }) => and(gt(column, filter), lt(column, to)),
};

function compileText(column: SQL, condition: TextFilterCondition) {
  return textCompilers[condition.type ?? "empty"](
    column,
    condition.filter ?? "",
  );
}

function compileNumber(column: SQL, condition: NumberFilterCondition) {
  return numberCompilers[condition.type ?? "empty"]({
    column,
    filter: condition.filter ?? 0,
    to: condition.filterTo ?? 0,
  });
}

function compileCondition(
  columnId: string,
  target: FilterColumns[string],
  condition: FilterCondition,
): SQL | undefined {
  if (condition.filterType !== target.kind) {
    throw new ValidationError("Filter type does not match column", [
      {
        path: `filter_model.${columnId}`,
        message: `Column "${columnId}" takes a ${target.kind} filter`,
      },
    ]);
  }
  // One SQL shape for both target kinds: a Drizzle column wrapped in sql``
  // renders as the same column reference.
  const column = sql`${target.column}`;
  return condition.filterType === "text"
    ? compileText(column, condition)
    : compileNumber(column, condition);
}

function compileColumnFilter(
  columnId: string,
  target: FilterColumns[string],
  filter: ColumnFilter,
): SQL | undefined {
  if (!("conditions" in filter)) {
    return compileCondition(columnId, target, filter);
  }
  const clauses = filter.conditions.map((condition) =>
    compileCondition(columnId, target, condition),
  );
  if (filter.operator === "AND") {
    return and(...clauses);
  }
  // An empty OR branch matches everything, so the whole OR does too.
  return clauses.includes(undefined) ? undefined : or(...clauses);
}

/** Compile a grid filter model to a WHERE clause (undefined = no filter). */
export function compileFilterModel(
  filterModel: FilterModel,
  columns: FilterColumns,
): SQL | undefined {
  const clauses = Object.entries(filterModel).map(([columnId, filter]) => {
    const target = columns[columnId];
    if (!target) {
      throw new ValidationError("Unknown filter column", [
        {
          path: `filter_model.${columnId}`,
          message: `Column "${columnId}" cannot be filtered`,
        },
      ]);
    }
    return compileColumnFilter(columnId, target, filter);
  });
  return and(...clauses);
}
