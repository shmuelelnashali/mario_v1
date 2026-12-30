import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { drawnAreas } from "../db/schema/work";
import { getWorkDb } from "../db/work";
import { ValidationError } from "../errors";
import { assertSafeSqlIdent } from "./identifiers";

/** The two tables of a Dataset's working view: enrichment ⋈ raw on mario_id. */
export type StagingPair = {
  rawTable: string;
  enrichmentTable: string;
};

export type StagingSide = "raw" | "enrichment";

/** A grid-visible staging column. `kind` picks the filter the grid offers. */
export type StagingColumnInfo = {
  name: string;
  kind: "text" | "number";
  /** False for non-text types (uuid, boolean, date…) that text filters cast. */
  isTextType: boolean;
};

const SIDE_ALIAS: Record<StagingSide, string> = { raw: "r", enrichment: "e" };

const NUMBER_TYPES = new Set([
  "smallint",
  "integer",
  "bigint",
  "numeric",
  "real",
  "double precision",
]);
const TEXT_TYPES = new Set(["text", "character varying", "character"]);

/**
 * Columns the grids do not show: geometry belongs to the map, the rest is
 * row bookkeeping.
 */
const HIDDEN_COLUMNS: Record<StagingSide, ReadonlySet<string>> = {
  raw: new Set(["geom", "mario_row_no"]),
  enrichment: new Set([
    "row_id",
    "ref_id",
    "row_version",
    "row_notes",
    "sent_by",
    "sent_at",
    "approved_by",
    "approved_at",
    "validation_issues",
    "commit_id",
    "publish_started_at",
    "published_at",
    "publish_error",
  ]),
};

const MARIO_ID = "mario_id";

function ident(name: string): SQL {
  return sql`${sql.identifier(assertSafeSqlIdent(name))}`;
}

function qualified(side: StagingSide, column: string): SQL {
  return sql`${sql.identifier(SIDE_ALIAS[side])}.${ident(column)}`;
}

/** Table columns in their physical order, without hidden ones. */
export async function listStagingColumns(
  physicalName: string,
  side: StagingSide = "raw",
): Promise<StagingColumnInfo[]> {
  assertSafeSqlIdent(physicalName);
  const result = await getWorkDb().execute<{
    column_name: string;
    data_type: string;
  }>(
    sql`SELECT column_name, data_type
          FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = ${physicalName}
         ORDER BY ordinal_position`,
  );
  return result.rows
    .filter((row) => !HIDDEN_COLUMNS[side].has(row.column_name))
    .map((row) => ({
      name: row.column_name,
      kind: NUMBER_TYPES.has(row.data_type) ? "number" : "text",
      isTextType: TEXT_TYPES.has(row.data_type),
    }));
}

/** Position of a work row in the stable order: its raw row, then instance. */
export type StagingCursor = { marioId: string; instanceNo: number };

const CURSOR_PATTERN =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):(\d{1,5})$/i;

/** The opaque cursor a client echoes back: `<mario_id>:<instance_no>`. */
export function parseStagingCursor(value: string): StagingCursor {
  const match = CURSOR_PATTERN.exec(value);
  const marioId = match?.[1];
  if (!marioId) {
    throw new ValidationError("Invalid rows cursor");
  }
  return { marioId, instanceNo: Number(match[2]) };
}

/** A keyset bound: rows after (`>`) or before (`<`) a work row. */
export type StagingBound = { op: ">" | "<"; cursor: StagingCursor };

// Fixed fragments, so an operator can never be anything but these.
const BOUND_OPERATOR: Record<StagingBound["op"], SQL> = {
  ">": sql`>`,
  "<": sql`<`,
};

const RAW_BOUND_OPERATOR: Record<StagingBound["op"], SQL> = {
  ">": sql`>=`,
  "<": sql`<=`,
};

/**
 * `enrichment AS e JOIN raw AS r ON r.mario_id = e.mario_id`. Every row of the
 * working view is a work row; a duplicated one repeats its raw row, so both
 * grids stay aligned row for row.
 */
export function stagingJoinSql(pair: StagingPair): SQL {
  return sql`${ident(pair.enrichmentTable)} AS ${sql.identifier(SIDE_ALIAS.enrichment)} JOIN ${ident(pair.rawTable)} AS ${sql.identifier(SIDE_ALIAS.raw)} ON ${qualified("raw", MARIO_ID)} = ${qualified("enrichment", MARIO_ID)}`;
}

/**
 * Row comparison, served by the unique (mario_id, instance_no) index. The raw
 * side repeats it (inclusive: other instances share the record): Postgres does
 * not carry it across the join, and would read the raw index from the start.
 */
export function stagingBoundSql({ op, cursor }: StagingBound): SQL {
  return sql`(${qualified("enrichment", MARIO_ID)}, ${qualified("enrichment", "instance_no")}) ${BOUND_OPERATOR[op]} (${cursor.marioId}::uuid, ${cursor.instanceNo}::smallint) AND ${qualified("raw", MARIO_ID)} ${RAW_BOUND_OPERATOR[op]} ${cursor.marioId}::uuid`;
}

/** `raw AS r` alone, for queries that need no enrichment column. */
export function stagingRawSql(rawTable: string): SQL {
  return sql`${ident(rawTable)} AS ${sql.identifier(SIDE_ALIAS.raw)}`;
}

/**
 * `enrichment AS e` alone, for counts that touch no raw column. Every work row
 * has exactly one raw row (a NOT NULL foreign key), so dropping the join
 * changes no count — only the cost of a scan over the whole view.
 */
export function stagingEnrichmentSql(enrichmentTable: string): SQL {
  return sql`${ident(enrichmentTable)} AS ${sql.identifier(SIDE_ALIAS.enrichment)}`;
}

/**
 * The raw row `r` has a work row `e` meeting `condition` (which may read both
 * sides). The map draws raw rows, while the grids' filter is over work rows:
 * a feature matches when any of its work rows does. Served by the unique
 * (mario_id, instance_no) index of the work table.
 */
export function stagingHasWorkRowSql(
  enrichmentTable: string,
  condition: SQL,
): SQL {
  return sql`EXISTS (SELECT 1 FROM ${stagingEnrichmentSql(enrichmentTable)} WHERE ${qualified("enrichment", MARIO_ID)} = ${qualified("raw", MARIO_ID)} AND (${condition}))`;
}

/** `r.mario_id`: the raw row id. */
export function stagingRawIdSql(): SQL {
  return qualified("raw", MARIO_ID);
}

/** `e.row_id`: the id of one row of the working view. */
export function stagingRowIdSql(): SQL {
  return qualified("enrichment", "row_id");
}

/** Stable row order for both grids. */
export function stagingOrderSql(direction: "asc" | "desc" = "asc"): SQL {
  const suffix = direction === "asc" ? sql`ASC` : sql`DESC`;
  return sql`${qualified("enrichment", MARIO_ID)} ${suffix}, ${qualified("enrichment", "instance_no")} ${suffix}`;
}

/** The row's own cursor, as the client sends it back. */
export function stagingCursorSql(): SQL {
  return sql`${qualified("enrichment", MARIO_ID)}::text || ':' || ${qualified("enrichment", "instance_no")}`;
}

/** `r.geom`: the raw table's geometry, the only side that has one. */
export function stagingGeometrySql(): SQL {
  return qualified("raw", "geom");
}

/**
 * The raw row lies in a drawn area. The polygon is read by id in a scalar
 * subquery, which Postgres runs once (an InitPlan), so the GiST index on
 * `geom` still serves the intersection. An id with no area reads NULL, and
 * NULL intersects nothing: an unknown area matches no row.
 */
export function stagingAreaSql(areaId: string): SQL {
  return sql`ST_Intersects(${stagingGeometrySql()}, (SELECT ${drawnAreas.geom} FROM ${drawnAreas} WHERE ${drawnAreas.id} = ${areaId}))`;
}

/** One selected column, under its own name. mario_id always comes from raw. */
export function stagingSelectSql(side: StagingSide, column: string): SQL {
  if (column === MARIO_ID) {
    return sql`${qualified("raw", MARIO_ID)}::text AS ${ident(MARIO_ID)}`;
  }
  return sql`${qualified(side, column)} AS ${ident(column)}`;
}

/**
 * Filter expression: text filters on non-text columns compare their text form.
 * mario_id is read from `idSide`: raw in the joined view, enrichment when a
 * count reads the enrichment table alone (the foreign key makes them equal).
 */
export function stagingFilterTargetSql(
  side: StagingSide,
  column: StagingColumnInfo,
  idSide: StagingSide = "raw",
): SQL {
  const target = qualified(
    column.name === MARIO_ID ? idSide : side,
    column.name,
  );
  return column.kind === "text" && !column.isTextType
    ? sql`(${target})::text`
    : target;
}
