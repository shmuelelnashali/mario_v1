// Real work PG with PostGIS. Skips without a DSN. Builds a tiny table shaped
// like a raw staging table (uuid mario_id + geom + one column) and drops it
// afterwards, so the spatial SQL runs against the real planner and PostGIS.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeWorkPool, getWorkDb } from "@/core/db/work";
import { findFeature, identifyFeature } from "@/modules/datasets/repository";

const hasDatabase = Boolean(process.env.WORK_DATABASE_URL);

const TABLE = "it_map_features";
const table = sql.identifier(TABLE);

const BIG_SQUARE = "6f1c2b0e-4d6a-4b8e-9c3f-2a7d5e8b1c40";
const SMALL_SQUARE = "0b8f3c2a-1e4d-4c6b-8a9f-7d2e5c1b3a60";
const POLE = "9d4e7a1b-2c3f-4e5d-8b6a-1f0c9e8d7b20";

describe.skipIf(!hasDatabase)("map feature queries (work PG)", () => {
  beforeAll(async () => {
    const db = getWorkDb();
    await db.execute(sql`DROP TABLE IF EXISTS ${table}`);
    await db.execute(
      sql`CREATE TABLE ${table} (mario_id uuid PRIMARY KEY, name text, geom geometry(Geometry, 4326))`,
    );
    // A small square inside a big one, and a point far from both.
    await db.execute(
      sql`INSERT INTO ${table} (mario_id, name, geom) VALUES
        (${BIG_SQUARE}, 'big', ST_MakeEnvelope(0, 0, 10, 10, 4326)),
        (${SMALL_SQUARE}, 'small', ST_MakeEnvelope(4, 4, 5, 5, 4326)),
        (${POLE}, 'pole', ST_SetSRID(ST_MakePoint(50, 50), 4326))`,
    );
  });

  afterAll(async () => {
    await getWorkDb().execute(sql`DROP TABLE IF EXISTS ${table}`);
    await closeWorkPool();
  });

  it("prefers the smaller of two polygons under the click", async () => {
    const marioId = await identifyFeature(TABLE, {
      lon: 4.5,
      lat: 4.5,
      tolerance: 0.001,
    });

    expect(marioId).toBe(SMALL_SQUARE);
  });

  it("finds a point within the click tolerance", async () => {
    const marioId = await identifyFeature(TABLE, {
      lon: 50.0004,
      lat: 50,
      tolerance: 0.001,
    });

    expect(marioId).toBe(POLE);
  });

  it("answers null for a click on empty ground", async () => {
    const marioId = await identifyFeature(TABLE, {
      lon: 30,
      lat: 30,
      tolerance: 0.001,
    });

    expect(marioId).toBeNull();
  });

  it("returns a feature's GeoJSON, bbox and columns in table order", async () => {
    const feature = await findFeature(TABLE, SMALL_SQUARE);

    expect(feature?.geometry?.type).toBe("Polygon");
    expect(feature?.bbox).toEqual([4, 4, 5, 5]);
    expect(Object.keys(feature?.properties ?? {})).toEqual([
      "mario_id",
      "name",
    ]);
    expect(feature?.properties.name).toBe("small");
  });

  it("returns null for an id no feature has", async () => {
    const feature = await findFeature(
      TABLE,
      "00000000-0000-4000-8000-000000000000",
    );

    expect(feature).toBeNull();
  });
});
