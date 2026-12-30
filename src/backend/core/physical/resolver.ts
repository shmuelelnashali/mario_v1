import "server-only";

import { desc, eq } from "drizzle-orm";

import { loadWorkDatabaseUrl } from "../config";
import { getManageDb } from "../db/manage";
import { getOrCreatePool } from "../db/pool";
import { physicalRegistry } from "../db/schema/manage";
import { quoteIdent } from "./identifiers";
import type { StagingPair } from "./staging-query";

type StagingKind = "raw" | "enrichment";

/** [minX, minY, maxX, maxY] in EPSG:4326. */
export type StagingExtent = [number, number, number, number];

type RegistryTable = {
  kind: string;
  physicalName: string;
  createdAt: Date;
};

const RAW_PREFIX = "stg_raw_";
const ENRICHMENT_PREFIX = "stg_enr_";

function tableSuffix(physicalName: string, prefix: string): string | null {
  return physicalName.startsWith(prefix)
    ? physicalName.slice(prefix.length)
    : null;
}

/**
 * The newest complete raw+enrichment pair. Tables of one import share a
 * suffix (`stg_raw_X` / `stg_enr_X`); picking the latest of each kind
 * independently can join two different imports and return no rows.
 */
export function pairStagingTables(
  rows: readonly RegistryTable[],
): StagingPair | null {
  const rawNames = new Set(
    rows.filter((row) => row.kind === "raw").map((row) => row.physicalName),
  );
  const enrichments = rows
    .filter((row) => row.kind === "enrichment")
    .slice()
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  for (const enrichment of enrichments) {
    const suffix = tableSuffix(enrichment.physicalName, ENRICHMENT_PREFIX);
    if (!suffix) {
      continue;
    }
    const rawTable = `${RAW_PREFIX}${suffix}`;
    if (rawNames.has(rawTable)) {
      return { rawTable, enrichmentTable: enrichment.physicalName };
    }
  }
  return null;
}

/** The Dataset's current raw+enrichment pair, or null when none is imported. */
export async function resolveStagingPair(
  datasetId: string,
): Promise<StagingPair | null> {
  const rows = await getManageDb()
    .select({
      kind: physicalRegistry.kind,
      physicalName: physicalRegistry.physicalName,
      createdAt: physicalRegistry.createdAt,
    })
    .from(physicalRegistry)
    .where(eq(physicalRegistry.datasetId, datasetId))
    .orderBy(desc(physicalRegistry.createdAt));
  return pairStagingTables(rows);
}

/** Physical name of a Dataset's staging table (latest import), or null. */
export async function resolveStagingTable(
  datasetId: string,
  kind: StagingKind,
): Promise<string | null> {
  const pair = await resolveStagingPair(datasetId);
  if (!pair) {
    return null;
  }
  return kind === "raw" ? pair.rawTable : pair.enrichmentTable;
}

/** Every staging table registered for a Dataset (all imports, both kinds). */
export async function listStagingTables(datasetId: string): Promise<string[]> {
  const rows = await getManageDb()
    .select({ physicalName: physicalRegistry.physicalName })
    .from(physicalRegistry)
    .where(eq(physicalRegistry.datasetId, datasetId));
  return rows.map((row) => row.physicalName);
}

type ExtentRow = {
  min_x: number | null;
  min_y: number | null;
  max_x: number | null;
  max_y: number | null;
};

/**
 * Whether a staging table has the `geom` column the import builds. Tables
 * imported before geometry support have none, and spatial SQL against them
 * would fail rather than come back empty.
 */
export async function hasStagingGeometry(
  physicalName: string,
): Promise<boolean> {
  const pool = getOrCreatePool("workPool", loadWorkDatabaseUrl());
  const result = await pool.query(
    `SELECT 1 FROM geometry_columns
      WHERE f_table_schema = 'public' AND f_table_name = $1 AND f_geometry_column = 'geom'`,
    [physicalName],
  );
  return (result.rowCount ?? 0) > 0;
}

/**
 * Bounds of a staging table's `geom`, for the map's opening view. Uses the
 * planner statistics the import's ANALYZE collected (no table scan); falls
 * back to a full ST_Extent only when they are missing. Null when the table
 * has no `geom` column (imported before geometry support) or no geometry.
 */
export async function estimateStagingExtent(
  physicalName: string,
): Promise<StagingExtent | null> {
  const table = quoteIdent(physicalName);
  const pool = getOrCreatePool("workPool", loadWorkDatabaseUrl());

  if (!(await hasStagingGeometry(physicalName))) {
    return null;
  }

  const estimated = await pool.query<ExtentRow>(
    `SELECT ST_XMin(e) AS min_x, ST_YMin(e) AS min_y, ST_XMax(e) AS max_x, ST_YMax(e) AS max_y
       FROM (SELECT ST_EstimatedExtent('public', $1, 'geom') AS e) s`,
    [physicalName],
  );
  const fromStats = toExtent(estimated.rows[0]);
  if (fromStats) {
    return fromStats;
  }

  const scanned = await pool.query<ExtentRow>(
    `SELECT ST_XMin(e) AS min_x, ST_YMin(e) AS min_y, ST_XMax(e) AS max_x, ST_YMax(e) AS max_y
       FROM (SELECT ST_Extent(geom) AS e FROM ${table}) s`,
  );
  return toExtent(scanned.rows[0]);
}

function toExtent(row: ExtentRow | undefined): StagingExtent | null {
  if (
    row?.min_x == null ||
    row.min_y == null ||
    row.max_x == null ||
    row.max_y == null
  ) {
    return null;
  }
  return [row.min_x, row.min_y, row.max_x, row.max_y];
}
