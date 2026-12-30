import "server-only";

import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { compileFilterModel } from "./compile-filter-model";
import type { FilterColumns } from "./compile-filter-model";
import type { SelectionRound } from "./filter-model";

/** One round's rows; `nullable` when a filter over a nullable column may yield NULL. */
type RoundPredicate = { condition: SQL; nullable: boolean };

function roundPredicate(
  round: SelectionRound,
  { columns, rowId, areaSql }: SelectionContext,
): RoundPredicate {
  if ("ids" in round) {
    if (round.ids.length === 0) {
      return { condition: sql`false`, nullable: false };
    }
    // One array parameter, not a list: Postgres types it from the column.
    return {
      condition: sql`(${rowId} = ANY(${sql.param(round.ids)}))`,
      nullable: false,
    };
  }
  const filter = compileFilterModel(round.filter_model, columns);
  const area = round.area_id ? requireAreaSql(areaSql)(round.area_id) : null;
  const condition =
    filter && area ? sql`(${filter}) and (${area})` : (filter ?? area);
  // No filter and no area is a press of "select all" over the whole view.
  // Parenthesized: the fold below puts it beside OR and AND NOT.
  return condition
    ? { condition: sql`(${condition})`, nullable: true }
    : { condition: sql`true`, nullable: false };
}

/**
 * A sub round as a real boolean. COALESCE is load-bearing here: a filter over
 * a nullable column can yield NULL, and `acc AND NOT NULL` is NULL — so the
 * round would drop rows it does not even cover (the POC lost 1.28M rows to
 * exactly this).
 *
 * Only here. An add round stays bare: `NULL OR r` is r, and wrapped in
 * COALESCE its `ST_Intersects` hides from the GiST index — the selection
 * summary scanned and joined all 1M rows (~2s) for 4 rows in a drawn area,
 * against 0.4ms bare.
 */
function excluded({ condition, nullable }: RoundPredicate): SQL {
  return nullable ? sql`coalesce(${condition}, false)` : condition;
}

/** Builds "the row lies in this drawn area" — core/physical knows the tables. */
export type AreaSql = (areaId: string) => SQL;

/** What the rounds are compiled against. */
export type SelectionContext = {
  /** The filter columns the rounds' filter models may name. */
  columns: FilterColumns;
  /** The row id that id rounds (ticked rows) are matched on. */
  rowId: SQL;
  /** How to read a drawn area; required once a round carries one. */
  areaSql?: AreaSql;
};

function requireAreaSql(areaSql: AreaSql | undefined): AreaSql {
  if (!areaSql) {
    // A caller bug, not bad input: a round carrying an area was compiled by
    // code that never said how to read areas. Silently dropping the area
    // would widen the selection to rows outside it.
    throw new Error("compileSelection: a round has an area but no areaSql");
  }
  return areaSql;
}

/**
 * The selection a log of rounds describes, as one condition over the working
 * view — the same one for the grids' `mario_selected`, the counts and
 * anything that later acts on "the selected rows".
 *
 * ⚠️ It may be NULL for a row, which means "not selected": right as is in a
 * WHERE or a FILTER (and indexable there), but a value read out of it — a
 * selected column — must be wrapped in `coalesce(…, false)`.
 *
 * Folded in order: `add` → `acc OR round`, `sub` → `acc AND NOT round`. Order
 * matters only between an add and a sub covering the same rows, and that is
 * the point: untick-then-retick resolves by position.
 *
 * ⚠️ An empty log is FALSE, explicitly. Every other "no condition" here means
 * "all rows", and an empty selection read that way would select the table.
 */
export function compileSelection(
  rounds: readonly SelectionRound[],
  context: SelectionContext,
): SQL {
  let selected: SQL | null = null;
  for (const round of rounds) {
    const predicate = roundPredicate(round, context);
    if (round.op === "add") {
      // The first add stands alone: `false OR r` is the same rows, but the
      // POC measured that identity costing 2.6s against 0.3s.
      selected =
        selected === null
          ? predicate.condition
          : sql`(${selected} or ${predicate.condition})`;
    } else if (selected !== null) {
      // A sub before any add removes from nothing.
      selected = sql`(${selected} and not ${excluded(predicate)})`;
    }
  }
  return selected ?? sql`false`;
}
