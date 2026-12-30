import "server-only";

import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

/**
 * A compiled condition kept for SQL that runs later — the map's tile
 * function — with its values still bound, never spliced into the text: the
 * text reads them from one jsonb parameter, and the caller binds the values
 * there (`EXECUTE … USING`).
 */
export type StoredCondition = {
  sql: string;
  params: StoredParam[];
};

/** One bound value: text, a number, NULL, or a list of text (ticked row ids). */
export type StoredParam = string | number | null | string[];

const dialect = new PgDialect();
const PLACEHOLDER = /\$(\d+)/g;

/**
 * Where `dataset_tiles` (work migration 0008) binds a map view's values: the
 * sixth parameter of its tile query. The stored text refers to it by number,
 * so the two must agree.
 */
const TILE_VIEW_PARAMS = "$6";

/**
 * Where `dataset_tiles` (work migration 0011) binds the selection's values,
 * beside the view's: the seventh parameter of its tile query.
 */
export const TILE_SELECTION_PARAMS = "$7";

function isTextList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

function readParam(paramsRef: string, value: unknown, index: number): string {
  // A number is compared with numeric columns; as text it would not be.
  if (typeof value === "number") {
    return `((${paramsRef}->>${index})::numeric)`;
  }
  if (typeof value === "string" || value === null) {
    return `(${paramsRef}->>${index})`;
  }
  // A list compared with `= ANY(…)`: text[], read once per query (the
  // subquery is not correlated, so Postgres runs it as an InitPlan).
  if (isTextList(value)) {
    return `(ARRAY(SELECT jsonb_array_elements_text(${paramsRef}->${index})))`;
  }
  throw new Error(`storedConditionOf: unsupported value ${typeof value}`);
}

/**
 * Render `condition` as text whose `$n` placeholders read element n-1 of the
 * jsonb at `paramsRef`. Values are typed by their JS type: strings as text,
 * numbers as numeric — the two kinds the grids' filters produce — and a
 * list of strings as text[] (a selection's ticked row ids).
 */
export function storedConditionOf(
  condition: SQL,
  paramsRef: string = TILE_VIEW_PARAMS,
): StoredCondition {
  const query = dialect.sqlToQuery(condition);
  const params = query.params.map((value) => {
    if (typeof value === "number" && !Number.isFinite(value)) {
      throw new Error("storedConditionOf: non-finite number");
    }
    return value as StoredParam;
  });
  let seen = 0;
  const text = query.sql.replace(PLACEHOLDER, (_match, digits: string) => {
    seen += 1;
    const index = Number(digits) - 1;
    return readParam(paramsRef, params[index], index);
  });
  // Every value read, each once: identifiers here are checked to be plain
  // (core/physical/identifiers), so a `$n` is always a placeholder.
  if (seen !== params.length) {
    throw new Error("storedConditionOf: placeholders and values disagree");
  }
  return { sql: text, params };
}
