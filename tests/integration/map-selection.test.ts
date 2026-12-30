// Real work PG with PostGIS. Skips without a DSN. Builds a raw/work pair with
// geometry, stores a compiled selection the way a selection write does, and
// reads the tile `dataset_tiles` draws: the map's red is the `picked` flag
// each feature carries, so this is the whole path from rounds to the map.
import { sql } from "drizzle-orm";
import MVT from "ol/format/MVT";
import type RenderFeature from "ol/render/Feature";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeWorkPool, getWorkDb } from "@/core/db/work";
import {
  dropStagingTables,
  seedEnrichmentRows,
  type StagingPair,
} from "@/core/physical";
import { createEnrichmentTableSql } from "@/core/physical/staging-sql";
import type { SelectionRound } from "@/core/query";
import {
  appendSelectionRound,
  clearSelection,
  compileMapSelection,
  deleteDatasetSelections,
} from "@/modules/datasets/repository";

const hasDatabase = Boolean(process.env.WORK_DATABASE_URL);

const pair: StagingPair = {
  rawTable: "stg_raw_itpick",
  enrichmentTable: "stg_enr_itpick",
};
const KEY = { userId: "USR-it-map-selection", datasetId: "DST-it-map-pick" };

// Four points in the tile z0/x0/y0 (the western half of the 4326 grid).
const NORTH_A = "1a2b3c4d-0000-4000-8000-000000000001";
const NORTH_B = "1a2b3c4d-0000-4000-8000-000000000002";
const SOUTH_A = "1a2b3c4d-0000-4000-8000-000000000003";
const SOUTH_B = "1a2b3c4d-0000-4000-8000-000000000004";

async function createPair(): Promise<void> {
  await dropStagingTables([pair.enrichmentTable, pair.rawTable]);
  const db = getWorkDb();
  await db.execute(
    sql.raw(
      `CREATE TABLE ${pair.rawTable} (mario_id uuid PRIMARY KEY, mario_row_no bigint NOT NULL, city text, geom geometry(Geometry, 4326))`,
    ),
  );
  await db.execute(
    sql.raw(`INSERT INTO ${pair.rawTable} (mario_id, mario_row_no, city, geom) VALUES
      ('${NORTH_A}', 1, 'North', ST_SetSRID(ST_MakePoint(-100, 40), 4326)),
      ('${NORTH_B}', 2, 'North', ST_SetSRID(ST_MakePoint(-90, 40), 4326)),
      ('${SOUTH_A}', 3, 'South', ST_SetSRID(ST_MakePoint(-100, -40), 4326)),
      ('${SOUTH_B}', 4, 'South', ST_SetSRID(ST_MakePoint(-90, -40), 4326))`),
  );
  await db.execute(
    createEnrichmentTableSql({
      physicalName: pair.enrichmentTable,
      rawPhysicalName: pair.rawTable,
      columns: [{ name: "tag", pgType: "text", nullable: true }],
    }),
  );
  await seedEnrichmentRows({
    rawPhysicalName: pair.rawTable,
    enrichmentPhysicalName: pair.enrichmentTable,
    refIdPrefix: "it-pick",
  });
}

async function rowIdOf(marioId: string): Promise<string> {
  const result = await getWorkDb().execute<{ row_id: string }>(
    sql`SELECT row_id FROM ${sql.identifier(pair.enrichmentTable)} WHERE mario_id = ${marioId}::uuid`,
  );
  const rowId = result.rows[0]?.row_id;
  if (!rowId) {
    throw new Error(`no work row for ${marioId}`);
  }
  return rowId;
}

/** Save a round as a selection write does: the map's condition with it. */
function select(round: SelectionRound) {
  return appendSelectionRound(KEY, round, async (rounds) => {
    const condition = await compileMapSelection(pair, rounds);
    return condition ? { rawTable: pair.rawTable, condition } : null;
  });
}

/** The ids the tile z0/x0/y0 marks as picked, as the map reads them. */
async function pickedIn(params: Record<string, string>): Promise<string[]> {
  const result = await getWorkDb().execute<{ tile: Buffer }>(
    sql`SELECT dataset_tiles(0, 0, 0, ${JSON.stringify({ table: pair.rawTable, ...params })}::json) AS tile`,
  );
  const tile = result.rows[0]?.tile;
  if (!tile || tile.length === 0) {
    return [];
  }
  // A copy: the Buffer may be a view into a larger, shared pool.
  const features: RenderFeature[] = new MVT().readFeatures(
    new Uint8Array(tile).buffer,
  );
  return features
    .filter((feature) => feature.get("picked") === 1)
    .map((feature) => String(feature.get("mario_id")))
    .sort();
}

describe.skipIf(!hasDatabase)("selection on the map (work PG)", () => {
  beforeAll(async () => {
    await createPair();
    await deleteDatasetSelections(KEY.datasetId);
  }, 60_000);

  afterAll(async () => {
    await deleteDatasetSelections(KEY.datasetId);
    await dropStagingTables([pair.enrichmentTable, pair.rawTable]);
    await closeWorkPool();
  });

  it("marks the features of ticked rows and of a filter round", async () => {
    await select({ op: "add", ids: [await rowIdOf(SOUTH_A)] });
    const saved = await select({
      op: "add",
      filter_model: {
        city: { filterType: "text", type: "equals", filter: "north" },
      },
      area_id: null,
    });

    expect(saved.mapKey).toMatch(/^MSL-[0-9a-f]{32}$/);
    expect(await pickedIn({ selection: saved.mapKey ?? "" })).toEqual(
      [NORTH_A, NORTH_B, SOUTH_A].sort(),
    );
  });

  it("unmarks a feature unticked after its filter round", async () => {
    const saved = await select({ op: "sub", ids: [await rowIdOf(NORTH_B)] });

    expect(await pickedIn({ selection: saved.mapKey ?? "" })).toEqual(
      [NORTH_A, SOUTH_A].sort(),
    );
  });

  it("marks nothing without a key, or with an unknown or malformed one", async () => {
    const saved = await select({ op: "add", ids: [] });
    const key = saved.mapKey ?? "";

    expect(await pickedIn({})).toEqual([]);
    expect(
      await pickedIn({ selection: "MSL-00000000000000000000000000000000" }),
    ).toEqual([]);
    expect(await pickedIn({ selection: `${key}' OR true --` })).toEqual([]);
  });

  it("drops the map key once the selection is cleared", async () => {
    const before = await select({ op: "add", ids: [] });
    const cleared = await clearSelection(KEY);

    expect(cleared.mapKey).toBeNull();
    expect(await pickedIn({ selection: before.mapKey ?? "" })).toEqual([]);
  });
});
