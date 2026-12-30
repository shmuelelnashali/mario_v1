import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { getWorkDb } from "@/core/db/work";
import {
  listStagingColumns,
  parseStagingCursor,
  stagingBoundSql,
  stagingAreaSql,
  stagingCursorSql,
  stagingEnrichmentSql,
  stagingFilterTargetSql,
  stagingJoinSql,
  stagingOrderSql,
  stagingRawIdSql,
  stagingRowIdSql,
  stagingSelectSql,
} from "@/core/physical";
import type {
  StagingColumnInfo,
  StagingPair,
  StagingSide,
} from "@/core/physical";
import { compileFilterModel, compileSelection } from "@/core/query";
import type { FilterColumns, FilterModel, SelectionRound } from "@/core/query";
import { filterColumnsFor, filterIdFor } from "@/modules/filters/public";

import { MARIO_CURSOR, MARIO_SELECTED } from "../schemas";
import type { DatasetRow, RowsPage, SelectionSummary } from "../schemas";

/** A work row's optimistic-lock version (hidden from the grid's columns). */
const ROW_VERSION = "row_version";
const VALIDATION_ISSUES = "validation_issues";

export type RowsWindow = {
  /** Index of the page's first row in the filtered order. */
  offset: number;
  limit: number;
  filterModel: FilterModel;
  /** The area drawn on the map; null for none. */
  areaId: string | null;
  /** Cursor of the row just before the page; null to find it from `offset`. */
  after: string | null;
  /** Count the whole filtered view as well (a scan; only when asked). */
  includeTotal: boolean;
  /** The viewer's selection, answered per row as `mario_selected`. */
  selection: readonly SelectionRound[];
};

export type PairColumns = Record<StagingSide, StagingColumnInfo[]>;

export async function listPairColumns(pair: StagingPair): Promise<PairColumns> {
  const [raw, enrichment] = await Promise.all([
    listStagingColumns(pair.rawTable, "raw"),
    listStagingColumns(pair.enrichmentTable, "enrichment"),
  ]);
  return { raw, enrichment };
}

/** ` WHERE (a) AND (b)` over the conditions present; empty when none are. */
function whereSql(...conditions: (SQL | undefined)[]): SQL {
  const present = conditions.filter(
    (condition): condition is SQL => condition !== undefined,
  );
  if (present.length === 0) {
    return sql``;
  }
  return sql` WHERE ${sql.join(
    present.map((condition) => sql`(${condition})`),
    sql` AND `,
  )}`;
}

/** Both conditions, either one, or none. */
function andSql(a: SQL | undefined, b: SQL | undefined): SQL | undefined {
  return a && b ? sql`(${a}) AND (${b})` : (a ?? b);
}

/**
 * The filter on screen as one condition: the grids' column filters AND the
 * area drawn on the map. The one place both reach the working view's rows.
 */
export function viewFilterSql(
  columns: FilterColumns,
  filterModel: FilterModel,
  areaId: string | null,
): SQL | undefined {
  return andSql(
    compileFilterModel(filterModel, columns),
    areaId ? stagingAreaSql(areaId) : undefined,
  );
}

/** Where a page starts reading: the top, after a row, or past the end. */
type PageStart =
  { from: "top" } | { from: "after"; cursor: string } | { from: "past-end" };

/**
 * The client's cursor when it has one. Otherwise (a jump to an arbitrary
 * page) the cursor of the row before the page, by an OFFSET that reads no row
 * data.
 */
async function resolvePageStart(
  pair: StagingPair,
  filter: SQL | undefined,
  window: RowsWindow,
): Promise<PageStart> {
  if (window.after) {
    return { from: "after", cursor: window.after };
  }
  if (window.offset === 0) {
    return { from: "top" };
  }
  const result = await getWorkDb().execute<{ cursor: string }>(
    sql`SELECT ${stagingCursorSql()} AS cursor FROM ${stagingJoinSql(pair)}${whereSql(filter)} ORDER BY ${stagingOrderSql()} LIMIT 1 OFFSET ${window.offset - 1}`,
  );
  const cursor = result.rows[0]?.cursor;
  return cursor ? { from: "after", cursor } : { from: "past-end" };
}

/** What a count scans, and the filter columns that scan can answer. */
type CountSource = { from: SQL; columns: FilterColumns };

/** The enrichment side's filter columns, under the ids the grids send. */
function enrichmentFilterColumns(columns: PairColumns): FilterColumns {
  const allowed: Record<string, FilterColumns[string]> = {};
  for (const column of columns.enrichment) {
    allowed[filterIdFor(columns, "enrichment", column.name)] = {
      column: stagingFilterTargetSql("enrichment", column, "enrichment"),
      kind: column.kind,
    };
  }
  return allowed;
}

/**
 * Every work row has exactly one raw row (a NOT NULL foreign key), so the
 * join adds no row and drops none — it only costs: on 1M rows a count over it
 * took ~390ms against ~50ms for the enrichment table alone. A count reads the
 * join only when one of its filters names a raw column (or an unknown one,
 * which the join's columns then reject as before) or a drawn area, which is
 * matched against the raw `geom`.
 */
function countSourceFor(
  pair: StagingPair,
  columns: PairColumns,
  filters: { filterModels: readonly FilterModel[]; hasArea: boolean },
): CountSource {
  const enrichmentOnly = enrichmentFilterColumns(columns);
  const isEnrichmentOnly =
    !filters.hasArea &&
    filters.filterModels.every((model) =>
      Object.keys(model).every((id) => Object.hasOwn(enrichmentOnly, id)),
    );
  return isEnrichmentOnly
    ? {
        from: stagingEnrichmentSql(pair.enrichmentTable),
        columns: enrichmentOnly,
      }
    : { from: stagingJoinSql(pair), columns: filterColumnsFor(columns) };
}

/** The filters inside a selection's rule rounds; id rounds name no column. */
function roundFilterModels(rounds: readonly SelectionRound[]): FilterModel[] {
  return rounds.flatMap((round) =>
    "filter_model" in round ? [round.filter_model] : [],
  );
}

function roundsHaveArea(rounds: readonly SelectionRound[]): boolean {
  return rounds.some((round) => "filter_model" in round && !!round.area_id);
}

async function countRows(
  pair: StagingPair,
  columns: PairColumns,
  view: { filterModel: FilterModel; areaId: string | null },
): Promise<number> {
  const source = countSourceFor(pair, columns, {
    filterModels: [view.filterModel],
    hasArea: view.areaId !== null,
  });
  const filter = viewFilterSql(source.columns, view.filterModel, view.areaId);
  const result = await getWorkDb().execute<{ total: number }>(
    sql`SELECT count(*)::int AS total FROM ${source.from}${whereSql(filter)}`,
  );
  return result.rows[0]?.total ?? 0;
}

/**
 * One page of one side of the working view, by keyset: the rows after the
 * page's cursor, read from the (mario_id, instance_no) index. Plus the
 * matching total when asked for.
 *
 * Each row carries `mario_selected`, computed here from the selection's
 * rounds: the browser holds one page, so it cannot answer "is this row
 * selected" for a row ticked by a rule. Evaluated for the page's rows only.
 */
export async function findRows(
  pair: StagingPair,
  side: StagingSide,
  window: RowsWindow,
): Promise<RowsPage<DatasetRow>> {
  const columns = await listPairColumns(pair);
  const joinColumns = filterColumnsFor(columns);
  const filter = viewFilterSql(joinColumns, window.filterModel, window.areaId);
  const selected = compileSelection(window.selection, {
    columns: joinColumns,
    rowId: stagingRowIdSql(),
    areaSql: stagingAreaSql,
  });
  const selectList = sql.join(
    [
      ...columns[side].map((column) => stagingSelectSql(side, column.name)),
      // The version a cell edit sends back as If-Match, and the row's failed
      // validation checks (the grid marks the cells); both columns are hidden.
      ...(side === "enrichment"
        ? [
            stagingSelectSql("enrichment", ROW_VERSION),
            stagingSelectSql("enrichment", VALIDATION_ISSUES),
          ]
        : []),
      sql`${stagingRowIdSql()} AS row_id`,
      sql`${stagingCursorSql()} AS ${sql.identifier(MARIO_CURSOR)}`,
      // A value, not a condition: NULL ("not selected") must read false.
      sql`coalesce(${selected}, false) AS ${sql.identifier(MARIO_SELECTED)}`,
    ],
    sql`, `,
  );

  const readPage = async (): Promise<DatasetRow[]> => {
    const start = await resolvePageStart(pair, filter, window);
    if (start.from === "past-end") {
      return [];
    }
    const bound =
      start.from === "after"
        ? stagingBoundSql({
            op: ">",
            cursor: parseStagingCursor(start.cursor),
          })
        : undefined;
    const result = await getWorkDb().execute<DatasetRow>(
      sql`SELECT ${selectList} FROM ${stagingJoinSql(pair)}${whereSql(filter, bound)} ORDER BY ${stagingOrderSql()} LIMIT ${window.limit}`,
    );
    return result.rows;
  };

  const [rows, total] = await Promise.all([
    readPage(),
    window.includeTotal ? countRows(pair, columns, window) : null,
  ]);
  return { rows, last_row: total };
}

export type RowPosition = {
  /** Zero-based index in the filtered order. */
  rowIndex: number;
  /** Cursor just before the page of `pageSize` holding the row; null on page 0. */
  pageCursor: string | null;
  rowId: string;
};

export type RowLookup = {
  marioId: string;
  filterModel: FilterModel;
  areaId: string | null;
  /** Size of the blocks the client pages in. */
  pageSize: number;
};

type FoundRow = { row_id: string; cursor: string };

/** The raw record's first instance that the filter shows. */
async function findFirstInstance(
  pair: StagingPair,
  filter: SQL | undefined,
  marioId: string,
): Promise<FoundRow | null> {
  const result = await getWorkDb().execute<FoundRow>(
    sql`SELECT ${stagingRowIdSql()} AS row_id, ${stagingCursorSql()} AS cursor FROM ${stagingJoinSql(pair)}${whereSql(filter, sql`${stagingRawIdSql()} = ${marioId}`)} ORDER BY ${stagingOrderSql()} LIMIT 1`,
  );
  return result.rows[0] ?? null;
}

/**
 * Where the first shown row of one raw record sits in the order findRows pages
 * by, under the same filter, or null when the filter hides it.
 *
 * The rank is a count of the filtered rows before this one. The page's cursor
 * is then found by walking BACK from the row: at most pageSize rows off the
 * index, where OFFSET rank would re-read every row before the page.
 */
export async function locateRow(
  pair: StagingPair,
  { marioId, filterModel, areaId, pageSize }: RowLookup,
): Promise<RowPosition | null> {
  const filter = viewFilterSql(
    filterColumnsFor(await listPairColumns(pair)),
    filterModel,
    areaId,
  );
  const found = await findFirstInstance(pair, filter, marioId);
  if (!found) {
    return null;
  }
  const before = whereSql(
    filter,
    stagingBoundSql({ op: "<", cursor: parseStagingCursor(found.cursor) }),
  );
  const ranked = await getWorkDb().execute<{ row_index: number }>(
    sql`SELECT count(*)::int AS row_index FROM ${stagingJoinSql(pair)}${before}`,
  );
  const rowIndex = ranked.rows[0]?.row_index ?? 0;

  const offsetInPage = rowIndex % pageSize;
  if (rowIndex === offsetInPage) {
    return { rowIndex, pageCursor: null, rowId: found.row_id };
  }
  // Descending from just before the row: offset k is the row k+1 places
  // back, so offsetInPage lands on the last row of the previous page.
  const cursor = await getWorkDb().execute<{ cursor: string }>(
    sql`SELECT ${stagingCursorSql()} AS cursor FROM ${stagingJoinSql(pair)}${before} ORDER BY ${stagingOrderSql("desc")} LIMIT 1 OFFSET ${offsetInPage}`,
  );
  return {
    rowIndex,
    pageCursor: cursor.rows[0]?.cursor ?? null,
    rowId: found.row_id,
  };
}
/**
 * The three numbers the selection header is drawn from, in one scan: all
 * selected rows, the selected ones matching the filter on screen, and all
 * rows matching it. "Full" / "partial" / "empty" is the ratio of the last two
 * — relative to the view, or the box could never read full under a filter.
 *
 * With nothing selected there is nothing to scan for: only the filtered count
 * is real, and it can use the filter's indexes.
 */
export async function countSelection(
  pair: StagingPair,
  view: { filterModel: FilterModel; areaId: string | null },
  selection: readonly SelectionRound[],
): Promise<SelectionSummary> {
  const columns = await listPairColumns(pair);
  if (selection.length === 0) {
    return {
      selected: 0,
      selected_matching: 0,
      matching: await countRows(pair, columns, view),
    };
  }
  // The filter on screen AND every round's: one raw column or area anywhere
  // needs the join for all three numbers, which come from the same scan.
  const source = countSourceFor(pair, columns, {
    filterModels: [view.filterModel, ...roundFilterModels(selection)],
    hasArea: view.areaId !== null || roundsHaveArea(selection),
  });
  const filter = viewFilterSql(source.columns, view.filterModel, view.areaId);
  const selected = compileSelection(selection, {
    columns: source.columns,
    rowId: stagingRowIdSql(),
    areaSql: stagingAreaSql,
  });
  const matching = filter ?? sql`true`;
  // A row neither selected nor matching adds to no count, so the scan skips
  // it — and with it, the indexes of both conditions apply (a drawn area's
  // GiST): ~2s down to under 1ms for an area over 1M rows. No filter: every
  // row matches, and there is nothing to skip.
  const scope = filter ? sql` WHERE (${selected}) OR (${filter})` : sql``;
  const result = await getWorkDb().execute<SelectionSummary>(
    sql`SELECT count(*) FILTER (WHERE ${selected})::int AS selected,
               count(*) FILTER (WHERE ${selected} AND ${matching})::int AS selected_matching,
               count(*) FILTER (WHERE ${matching})::int AS matching
          FROM ${source.from}${scope}`,
  );
  return result.rows[0] ?? { selected: 0, selected_matching: 0, matching: 0 };
}
