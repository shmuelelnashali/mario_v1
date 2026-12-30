import "server-only";

import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

import { createSystemId } from "../create-system-id";
import { withWorkUow } from "../db/uow";
import { getWorkDb } from "../db/work";
import { withWorkConnection } from "../db/work-session";
import { ValidationError } from "../errors";
import {
  enrichmentTableName,
  rawTableName,
  toPhysicalColumnName,
} from "./identifiers";
import { rethrowCopyFailure } from "./staging-copy-errors";
import {
  insertRawFromLoadBatchSql,
  insertRawFromLoadSql,
} from "./staging-load-sql";
import {
  analyzeStagingTableSql,
  copyLoadTableSql,
  countStagingRowsSql,
  countWorkApprovalSql,
  createEnrichmentTableSql,
  createLoadTableSql,
  createRawTableSql,
  dropStagingTableSql,
  rawColumnIndexSql,
  rawGeometryIndexSql,
  seedEnrichmentBatchFromRawSql,
  workCommitIndexSql,
} from "./staging-sql";

export type StagingColumn = {
  physicalName: string;
  pgType: string;
  nullable: boolean;
};

export type CreatedStagingPair = {
  rawPhysicalName: string;
  enrichmentPhysicalName: string;
  rawRegistryId: string;
  enrichmentRegistryId: string;
};

function toTableColumn(column: StagingColumn) {
  return {
    name: column.physicalName,
    pgType: column.pgType,
    nullable: column.nullable,
  };
}

export function buildColumnsFromSourceNames(
  sourceNames: string[],
): StagingColumn[] {
  const used = new Set<string>(["mario_id", "mario_row_no"]);
  return sourceNames.map((sourceName, index) => {
    let physicalName = toPhysicalColumnName(sourceName, index);
    let suffix = 2;
    while (used.has(physicalName)) {
      physicalName = assertSafeSuffix(
        toPhysicalColumnName(sourceName, index),
        suffix,
      );
      suffix += 1;
    }
    used.add(physicalName);
    return {
      physicalName,
      pgType: "text",
      nullable: true,
    };
  });
}

function assertSafeSuffix(base: string, suffix: number): string {
  return toPhysicalColumnName(`${base}_${suffix}`, suffix);
}

/**
 * Creates the paired raw + enrichment staging tables in the work DB and
 * returns their physical names plus registry ids for later registration.
 */
export async function createRawAndEnrichmentTables(input: {
  suffix: string;
  rawColumns: StagingColumn[];
  enrichmentColumns: StagingColumn[];
  /** Adds the PostGIS `geom` column to the raw table. */
  withGeometry?: boolean;
  /** Called after each of the two tables is created. */
  onCreated?: (loaded: number) => void;
}): Promise<CreatedStagingPair> {
  const rawPhysicalName = rawTableName(input.suffix);
  const enrichmentPhysicalName = enrichmentTableName(input.suffix);

  await withWorkUow(async (tx) => {
    await tx.execute(
      createRawTableSql({
        physicalName: rawPhysicalName,
        columns: input.rawColumns.map(toTableColumn),
        withGeometry: input.withGeometry,
      }),
    );
    input.onCreated?.(1);
    await tx.execute(
      createEnrichmentTableSql({
        physicalName: enrichmentPhysicalName,
        rawPhysicalName,
        columns: input.enrichmentColumns.map(toTableColumn),
      }),
    );
    await tx.execute(workCommitIndexSql(enrichmentPhysicalName));
    input.onCreated?.(2);
  });

  return {
    rawPhysicalName,
    enrichmentPhysicalName,
    rawRegistryId: createSystemId("PHY"),
    enrichmentRegistryId: createSystemId("PHY"),
  };
}

export async function dropStagingTables(names: string[]): Promise<void> {
  if (names.length === 0) {
    return;
  }
  await withWorkUow(async (tx) => {
    for (const name of names) {
      await tx.execute(dropStagingTableSql(name));
    }
  });
}

/**
 * Shared staging batch size for COPY yields, geom convert, and enrichment
 * seed. 100k keeps Postgres/Node throughput high while still emitting progress
 * and avoiding one giant statement/buffer that stalls the event loop.
 */
const STAGING_BATCH_ROWS = 100_000;
const COPY_BATCH_ROWS = STAGING_BATCH_ROWS;
const CONVERT_BATCH_ROWS = STAGING_BATCH_ROWS;

/** Session-local load table; dropped with the transaction that created it. */
const LOAD_TABLE = "stg_load";

/**
 * Source rows → raw table. COPY lands every source column as text in a temp
 * table, then INSERT…SELECT writes the raw table: typed columns cast safely
 * (a value that does not fit becomes NULL), and GeoJSON or WKT text turned
 * into `geom` when `geometryColumn` is set. With geometry, convert runs in batches
 * so progress tracks the slow PostGIS work rather than the fast COPY.
 *
 * Pass `csvFilePath` when the on-disk CSV header order matches the COPY
 * columns (skips Node parse/re-encode). Otherwise pass `rows`.
 */
export async function loadRawRows(input: {
  physicalName: string;
  /** COPY order: one per value in each row, geometry column included. */
  sourceColumns: string[];
  /** Raw table columns (geometry excluded), with their target types. */
  columns: StagingColumn[];
  geometryColumn?: string;
  /** Projected row stream (required when `csvFilePath` is omitted). */
  rows?: AsyncIterable<string[]>;
  /**
   * UTF-8 CSV on disk whose header matches `sourceColumns` order. Streams
   * into COPY with HEADER true.
   */
  csvFilePath?: string;
  /**
   * Rows progressed so far: COPY batches when there is no geometry; convert
   * batches when `geometryColumn` is set.
   */
  onLoaded?: (loaded: number) => void;
}): Promise<void> {
  if (input.sourceColumns.length === 0) {
    return;
  }
  if (!input.csvFilePath && !input.rows) {
    throw new Error("loadRawRows requires csvFilePath or rows");
  }

  const typedColumns = input.columns.map((column) => ({
    name: column.physicalName,
    pgType: column.pgType,
  }));
  const reportCopyProgress = input.geometryColumn ? undefined : input.onLoaded;

  await withWorkConnection(async (connection) => {
    await connection.db.transaction(async (tx) => {
      await tx.execute(createLoadTableSql(LOAD_TABLE, input.sourceColumns));
      try {
        if (input.csvFilePath) {
          await connection.copyCsv(
            copyLoadTableSql(LOAD_TABLE, input.sourceColumns, {
              header: true,
            }),
            createReadStream(input.csvFilePath),
          );
        } else if (input.rows) {
          await connection.copyCsv(
            copyLoadTableSql(LOAD_TABLE, input.sourceColumns),
            Readable.from(csvCopyLines(input.rows, reportCopyProgress), {
              objectMode: false,
            }),
          );
        }
      } catch (error) {
        rethrowCopyFailure(error);
      }
      try {
        if (input.geometryColumn) {
          await insertRawFromLoadInBatches({
            executeBatch: async (afterMarioId) => {
              const result = await tx.execute<{
                count: string;
                last_id: string | null;
              }>(
                insertRawFromLoadBatchSql({
                  rawPhysicalName: input.physicalName,
                  loadTableName: LOAD_TABLE,
                  columns: typedColumns,
                  geometryColumn: input.geometryColumn,
                  afterMarioId,
                  limit: CONVERT_BATCH_ROWS,
                }),
              );
              const row = result.rows.at(0);
              return {
                count: Number(row?.count ?? 0),
                lastId: row?.last_id ?? null,
              };
            },
            batchSize: CONVERT_BATCH_ROWS,
            onLoaded: input.onLoaded,
          });
        } else {
          await tx.execute(
            insertRawFromLoadSql({
              rawPhysicalName: input.physicalName,
              loadTableName: LOAD_TABLE,
              columns: typedColumns,
            }),
          );
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new ValidationError(
          `Could not convert the source rows: ${reason}`,
        );
      }
    });
  });
}

/** Keyset-drain insert batches; exported for unit tests. */
export async function insertRawFromLoadInBatches(input: {
  executeBatch: (
    afterMarioId: string | null,
  ) => Promise<{ count: number; lastId: string | null }>;
  batchSize: number;
  onLoaded?: (loaded: number) => void;
}): Promise<void> {
  let afterMarioId: string | null = null;
  let loaded = 0;
  for (;;) {
    const batch = await input.executeBatch(afterMarioId);
    if (batch.count <= 0) {
      break;
    }
    loaded += batch.count;
    afterMarioId = batch.lastId ?? afterMarioId;
    input.onLoaded?.(loaded);
    if (batch.count < input.batchSize) {
      break;
    }
  }
}

/**
 * Indexes a freshly loaded raw table for the map and the grids: GiST on geom,
 * a filter index per column (see rawColumnIndexSql), then ANALYZE so the
 * planner — and the map's estimated extent — see the new rows.
 */
/** Geometry index, one index per column, then ANALYZE. */
export function indexStepCount(
  columnCount: number,
  withGeometry: boolean,
): number {
  return columnCount + (withGeometry ? 1 : 0) + 1;
}

export async function indexRawTable(input: {
  physicalName: string;
  columns: StagingColumn[];
  withGeometry: boolean;
  /** Called after each index and after ANALYZE. */
  onCreated?: (loaded: number) => void;
}): Promise<void> {
  let loaded = 0;
  const created = () => {
    loaded += 1;
    input.onCreated?.(loaded);
  };
  await withWorkUow(async (tx) => {
    if (input.withGeometry) {
      await tx.execute(rawGeometryIndexSql(input.physicalName));
      created();
    }
    for (const [position, column] of input.columns.entries()) {
      await tx.execute(
        rawColumnIndexSql(
          input.physicalName,
          { name: column.physicalName, pgType: column.pgType },
          position,
        ),
      );
      created();
    }
    await tx.execute(analyzeStagingTableSql(input.physicalName));
    created();
  });
}

/** One work row (instance 0) per raw row, sharing mario_id. Cells stay NULL. */
export async function seedEnrichmentRows(input: {
  rawPhysicalName: string;
  enrichmentPhysicalName: string;
  refIdPrefix: string;
  /** Rows inserted so far across batches. */
  onSeeded?: (loaded: number) => void;
}): Promise<void> {
  let afterMarioId: string | null = null;
  let loaded = 0;
  for (;;) {
    const batch = await seedEnrichmentBatch({
      enrichmentPhysicalName: input.enrichmentPhysicalName,
      rawPhysicalName: input.rawPhysicalName,
      refIdPrefix: input.refIdPrefix,
      afterMarioId,
    });
    if (batch.count <= 0) {
      break;
    }
    loaded += batch.count;
    afterMarioId = batch.lastId ?? afterMarioId;
    input.onSeeded?.(loaded);
    if (batch.count < STAGING_BATCH_ROWS) {
      break;
    }
  }
}

async function seedEnrichmentBatch(input: {
  enrichmentPhysicalName: string;
  rawPhysicalName: string;
  refIdPrefix: string;
  afterMarioId: string | null;
}): Promise<{ count: number; lastId: string | null }> {
  const result = await getWorkDb().execute<{
    count: string;
    last_id: string | null;
  }>(
    seedEnrichmentBatchFromRawSql({
      ...input,
      limit: STAGING_BATCH_ROWS,
    }),
  );
  const row = result.rows.at(0);
  return {
    count: Number(row?.count ?? 0),
    lastId: row?.last_id ?? null,
  };
}

export async function countStagingRows(physicalName: string): Promise<number> {
  const result = await getWorkDb().execute<{ count: string }>(
    countStagingRowsSql(physicalName),
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function countWorkApproval(
  physicalName: string,
): Promise<{ approved: number; inProgress: number }> {
  const result = await getWorkDb().execute<{
    approved: string;
    in_progress: string;
  }>(countWorkApprovalSql(physicalName));
  return {
    approved: Number(result.rows[0]?.approved ?? 0),
    inProgress: Number(result.rows[0]?.in_progress ?? 0),
  };
}

async function* csvCopyLines(
  rows: AsyncIterable<string[]>,
  onLoaded?: (loaded: number) => void,
): AsyncGenerator<string> {
  const batch: string[] = [];
  let delivered = 0;
  for await (const row of rows) {
    batch.push(`${row.map((value) => escapeCsv(value)).join(",")}\n`);
    delivered += 1;
    if (batch.length >= COPY_BATCH_ROWS) {
      yield batch.join("");
      batch.length = 0;
      onLoaded?.(delivered);
    }
  }
  if (batch.length > 0) {
    yield batch.join("");
    onLoaded?.(delivered);
  }
}

function escapeCsv(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}
