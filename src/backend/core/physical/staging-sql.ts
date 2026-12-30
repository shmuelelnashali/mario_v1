import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { assertSafeSqlIdent } from "./identifiers";

/** Raw geometry lives in one PostGIS column on the project's EPSG:4326 grid. */
const GEOMETRY_COLUMN = "geom";
const ROW_NO_COLUMN = "mario_row_no";

const ALLOWED_PG_TYPES = new Set([
  "text",
  "boolean",
  "smallint",
  "integer",
  "bigint",
  "numeric",
  "double precision",
  "date",
  "timestamp",
  "timestamptz",
  "jsonb",
  "geometry",
]);

const SMALLINT_PATTERN = "'^[-+]?[0-9]{1,4}$'";
const INTEGER_PATTERN = "'^[-+]?[0-9]{1,9}$'";
const BIGINT_PATTERN = "'^[-+]?[0-9]{1,18}$'";
const DECIMAL_PATTERN =
  "'^[-+]?([0-9]+[.]?[0-9]*|[.][0-9]+)([eE][-+]?[0-9]+)?$'";
const BOOLEAN_ARMS = sql.raw(
  " WHEN 'true' THEN true WHEN 't' THEN true WHEN 'yes' THEN true WHEN '1' THEN true WHEN 'false' THEN false WHEN 'f' THEN false WHEN 'no' THEN false WHEN '0' THEN false END",
);

/** A typed raw column, loaded from a text column of the same name. */
export type TypedColumn = { name: string; pgType: string };

type TableColumn = TypedColumn & { nullable: boolean };

function ident(name: string): SQL {
  return sql`${sql.identifier(assertSafeSqlIdent(name))}`;
}

/** Unknown types fall back to text, matching the importer's previous guard. */
function normalizePgType(pgType: string): string {
  const normalized = pgType.toLowerCase();
  if (ALLOWED_PG_TYPES.has(normalized)) {
    return normalized;
  }
  return "text";
}

function pgTypeSql(pgType: string): SQL {
  return sql.raw(normalizePgType(pgType));
}

function comma(): SQL {
  return sql`, `;
}

/** Raw staging rows get their id from Postgres, not from Node. */
export function rawMarioIdColumnSql(): SQL {
  return sql.join([
    ident("mario_id"),
    sql` uuid PRIMARY KEY DEFAULT gen_random_uuid()`,
  ]);
}

/** Enrichment reuses the raw id, so this column has no default of its own. */
export function enrichmentMarioIdColumnSql(): SQL {
  return sql.join([ident("mario_id"), sql` uuid NOT NULL`]);
}

/** 1-based position of the row in the source layer; the base of `ref_id`. */
function rawRowNoColumnSql(): SQL {
  return sql.join([ident(ROW_NO_COLUMN), sql` bigint NOT NULL`]);
}

export function rawGeometryColumnSql(): SQL {
  return sql.join([ident(GEOMETRY_COLUMN), sql` geometry(Geometry, 4326)`]);
}

function dataColumnSql(name: string, pgType: string, isNotNull: boolean): SQL {
  const typed = sql.join([ident(name), sql` `, pgTypeSql(pgType)]);
  if (!isNotNull) {
    return typed;
  }
  return sql.join([typed, sql` NOT NULL`]);
}

function createTableSql(physicalName: string, columns: SQL[]): SQL {
  return sql.join([
    sql`CREATE TABLE `,
    ident(physicalName),
    sql` (`,
    sql.join(columns, comma()),
    sql`)`,
  ]);
}

export function createRawTableSql(input: {
  physicalName: string;
  columns: TableColumn[];
  withGeometry?: boolean;
}): SQL {
  const columns = [
    rawMarioIdColumnSql(),
    rawRowNoColumnSql(),
    ...input.columns.map((column) =>
      dataColumnSql(column.name, column.pgType, !column.nullable),
    ),
  ];
  if (input.withGeometry) {
    columns.push(rawGeometryColumnSql());
  }
  return createTableSql(input.physicalName, columns);
}

/** `validation_status` from `validation_issues`: error / warning / ok / NULL. */
const VALIDATION_STATUS_SQL = [
  `CASE WHEN "validation_issues" IS NULL THEN NULL`,
  `WHEN "validation_issues" @> '[{"severity":"error"}]'::jsonb THEN 'error'`,
  `WHEN "validation_issues" <> '[]'::jsonb THEN 'warning'`,
  `ELSE 'ok' END`,
].join(" ");

/**
 * System columns of a work (enrichment) table. One row per raw row at import
 * (`instance_no = 0`); duplicates add instances of the same `mario_id`.
 */
function enrichmentSystemColumnsSql(rawPhysicalName: string): SQL[] {
  return [
    sql`"row_id" text PRIMARY KEY DEFAULT gen_system_id('WRK')`,
    sql.join([
      enrichmentMarioIdColumnSql(),
      sql` REFERENCES `,
      ident(rawPhysicalName),
      sql` ("mario_id")`,
    ]),
    sql`"instance_no" smallint NOT NULL DEFAULT 0 CHECK ("instance_no" >= 0)`,
    sql`"ref_id" text NOT NULL`,
    sql`"target_table_id" text`,
    sql`"row_version" integer NOT NULL DEFAULT 1`,
    sql`"row_notes" jsonb NOT NULL DEFAULT '{}'::jsonb`,
    sql`"sent_by" text`,
    sql`"sent_at" timestamptz`,
    sql`"approved_by" text`,
    sql`"approved_at" timestamptz`,
    sql`"approval_note" text`,
    // Work migration 0013 adds it to tables imported before it existed.
    sql`"entity_status" text NOT NULL DEFAULT 'untagged'`,
    // Validation results (work migration 0014 adds them to older tables).
    sql`"validation_issues" jsonb`,
    sql.raw(
      `"validation_status" text GENERATED ALWAYS AS (${VALIDATION_STATUS_SQL}) STORED`,
    ),
    // Publishing (work migration 0017 adds them to older tables).
    sql`"commit_id" text`,
    sql`"publish_started_at" timestamptz`,
    sql`"published_at" timestamptz`,
    sql`"publish_error" text`,
  ];
}

export function createEnrichmentTableSql(input: {
  physicalName: string;
  rawPhysicalName: string;
  columns: TableColumn[];
}): SQL {
  return createTableSql(input.physicalName, [
    ...enrichmentSystemColumnsSql(input.rawPhysicalName),
    ...input.columns.map((column) =>
      dataColumnSql(column.name, column.pgType, false),
    ),
    sql.join([
      sql`CONSTRAINT `,
      ident(`${input.physicalName}_raw_instance_uidx`),
      sql` UNIQUE ("mario_id", "instance_no")`,
    ]),
    sql`CHECK ("sent_at" IS NULL OR "target_table_id" IS NOT NULL)`,
  ]);
}

/** A Commit's rows are read by its id; most rows of a large table have none. */
export function workCommitIndexSql(physicalName: string): SQL {
  return sql.join([
    sql`CREATE INDEX `,
    ident(`${physicalName}_commit_idx`),
    sql` ON `,
    ident(physicalName),
    sql` ("commit_id", "row_id") WHERE "commit_id" IS NOT NULL`,
  ]);
}

/**
 * Session-local load table: every source column as text, plus mario_id with
 * its default — so ids are minted here and carried into the raw table.
 */
export function createLoadTableSql(
  loadTableName: string,
  sourceColumns: string[],
): SQL {
  const columns = [
    sql.join([ident("mario_id"), sql` uuid DEFAULT gen_random_uuid()`]),
    // COPY names only the source columns, so this counts rows in file order.
    sql.join([ident(ROW_NO_COLUMN), sql` bigint GENERATED ALWAYS AS IDENTITY`]),
    ...sourceColumns.map((name) => sql.join([ident(name), sql` text`])),
  ];
  return sql.join([
    sql`CREATE TEMP TABLE `,
    ident(loadTableName),
    sql` (`,
    sql.join(columns, comma()),
    sql`) ON COMMIT DROP`,
  ]);
}

export function copyLoadTableSql(
  loadTableName: string,
  sourceColumns: string[],
  options?: { header?: boolean },
): SQL {
  const withOptions = options?.header
    ? sql` WITH (FORMAT csv, HEADER true, NULL '')`
    : sql` WITH (FORMAT csv, NULL '')`;
  return sql.join([
    sql`COPY `,
    ident(loadTableName),
    sql` (`,
    sql.join(
      sourceColumns.map((name) => ident(name)),
      comma(),
    ),
    sql`) FROM STDIN`,
    withOptions,
  ]);
}

function trimmed(column: string): SQL {
  return sql.join([sql`btrim(`, ident(column), sql`)`]);
}

function guardedCast(column: string, pattern: string, pgType: string): SQL {
  return sql.join([
    sql`CASE WHEN `,
    trimmed(column),
    sql` ~ `,
    sql.raw(pattern),
    sql` THEN `,
    trimmed(column),
    sql`::`,
    pgTypeSql(pgType),
    sql` END`,
  ]);
}

function booleanCast(column: string): SQL {
  return sql.join([sql`CASE lower(`, trimmed(column), sql`)`, BOOLEAN_ARMS]);
}

function directCast(column: string, pgType: string): SQL {
  return sql.join([
    sql`NULLIF(`,
    trimmed(column),
    sql`, '')::`,
    pgTypeSql(pgType),
  ]);
}

/**
 * Text → column type without failing the import: a value that does not fit
 * the type becomes NULL (as in the POC importer). Integer widths are bounded
 * by digit count so a cast can never overflow. Types with no safe pattern
 * (date, timestamp, jsonb) cast directly — only chosen by hand in the columns
 * step, never inferred.
 */
export function castFromTextSql(column: string, pgType: string): SQL {
  switch (normalizePgType(pgType)) {
    case "text":
      return ident(column);
    case "smallint":
      return guardedCast(column, SMALLINT_PATTERN, "smallint");
    case "integer":
      return guardedCast(column, INTEGER_PATTERN, "integer");
    case "bigint":
      return guardedCast(column, BIGINT_PATTERN, "bigint");
    case "numeric":
      return guardedCast(column, DECIMAL_PATTERN, "numeric");
    case "double precision":
      return guardedCast(column, DECIMAL_PATTERN, "double precision");
    case "boolean":
      return booleanCast(column);
    default:
      return directCast(column, pgType);
  }
}

/**
 * Filter index for one raw column. Text gets a trigram GIN (serves the grid's
 * ILIKE filters and has no row-size limit, unlike a btree on long text);
 * every other type gets a btree. Named by position, so long column names
 * never push the index name past Postgres' 63 characters.
 */
export function rawColumnIndexSql(
  rawPhysicalName: string,
  column: TypedColumn,
  position: number,
): SQL {
  const indexSuffix =
    normalizePgType(column.pgType) === "text" ? "trgm" : "btree";
  const using =
    indexSuffix === "trgm"
      ? sql.join([sql` USING gin (`, ident(column.name), sql` gin_trgm_ops)`])
      : sql.join([sql` (`, ident(column.name), sql`)`]);
  return sql.join([
    sql`CREATE INDEX `,
    ident(`${rawPhysicalName}_c${position}_${indexSuffix}`),
    sql` ON `,
    ident(rawPhysicalName),
    using,
  ]);
}

/** GiST on geom: tile functions filter each tile with `geom && envelope`. */
export function rawGeometryIndexSql(rawPhysicalName: string): SQL {
  return sql.join([
    sql`CREATE INDEX `,
    ident(`${rawPhysicalName}_geom_gist`),
    sql` ON `,
    ident(rawPhysicalName),
    sql` USING gist (`,
    ident(GEOMETRY_COLUMN),
    sql`)`,
  ]);
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuidLiteral(value: string): string {
  if (!UUID_PATTERN.test(value)) {
    throw new Error("Invalid mario_id for enrichment seed");
  }
  return value.toLowerCase();
}

/**
 * One enrichment batch ordered by mario_id. `afterMarioId` is exclusive; null
 * starts from the first row. Returns inserted count and the last mario_id.
 */
export function seedEnrichmentBatchFromRawSql(input: {
  enrichmentPhysicalName: string;
  rawPhysicalName: string;
  /** `ref_id` is `<prefix>-<source row number>`, shared by all instances. */
  refIdPrefix: string;
  afterMarioId: string | null;
  limit: number;
}): SQL {
  const fromClause = input.afterMarioId
    ? sql.join([
        sql` FROM `,
        ident(input.rawPhysicalName),
        sql` WHERE `,
        ident("mario_id"),
        sql` > `,
        sql.raw(`'${assertUuidLiteral(input.afterMarioId)}'::uuid`),
      ])
    : sql.join([sql` FROM `, ident(input.rawPhysicalName)]);
  const limit = Math.max(1, Math.floor(input.limit));
  return sql.join([
    sql`WITH inserted AS (INSERT INTO `,
    ident(input.enrichmentPhysicalName),
    sql` ("mario_id", "ref_id") SELECT "mario_id", ${input.refIdPrefix}::text || '-' || `,
    ident(ROW_NO_COLUMN),
    fromClause,
    sql` ORDER BY `,
    ident("mario_id"),
    sql` LIMIT `,
    sql.raw(String(limit)),
    sql` RETURNING `,
    ident("mario_id"),
    // Postgres has no max(uuid); text order matches uuid hex order.
    sql`) SELECT count(*)::text AS count, max(`,
    ident("mario_id"),
    sql`::text) AS last_id FROM inserted`,
  ]);
}

export function dropStagingTableSql(physicalName: string): SQL {
  return sql.join([
    sql`DROP TABLE IF EXISTS `,
    ident(physicalName),
    sql` CASCADE`,
  ]);
}

export function analyzeStagingTableSql(physicalName: string): SQL {
  return sql.join([sql`ANALYZE `, ident(physicalName)]);
}

export function countStagingRowsSql(physicalName: string): SQL {
  return sql.join([
    sql`SELECT count(*)::text AS count FROM `,
    ident(physicalName),
  ]);
}

/** Approved vs still-open work rows. `approved_at` stays empty until approval exists. */
export function countWorkApprovalSql(physicalName: string): SQL {
  return sql.join([
    sql`SELECT count(*) FILTER (WHERE "approved_at" IS NOT NULL)::text AS approved, count(*) FILTER (WHERE "approved_at" IS NULL)::text AS in_progress FROM `,
    ident(physicalName),
  ]);
}
