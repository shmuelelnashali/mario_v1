import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import {
  insertRawFromLoadBatchSql,
  insertRawFromLoadSql,
} from "./staging-load-sql";
import {
  analyzeStagingTableSql,
  castFromTextSql,
  copyLoadTableSql,
  countStagingRowsSql,
  countWorkApprovalSql,
  createEnrichmentTableSql,
  createLoadTableSql,
  createRawTableSql,
  dropStagingTableSql,
  enrichmentMarioIdColumnSql,
  rawColumnIndexSql,
  rawGeometryColumnSql,
  rawGeometryIndexSql,
  rawMarioIdColumnSql,
  seedEnrichmentBatchFromRawSql,
} from "./staging-sql";

const dialect = new PgDialect();

function text(fragment: Parameters<PgDialect["sqlToQuery"]>[0]): string {
  return dialect.sqlToQuery(fragment).sql;
}

describe("staging row id SQL", () => {
  it("assigns raw mario_id with gen_random_uuid()", () => {
    expect(text(rawMarioIdColumnSql())).toBe(
      '"mario_id" uuid PRIMARY KEY DEFAULT gen_random_uuid()',
    );
  });

  it("stores enrichment mario_id without a second default", () => {
    expect(text(enrichmentMarioIdColumnSql())).toBe('"mario_id" uuid NOT NULL');
  });

  it("seeds one work row per raw row, in ordered batches after a mario_id", () => {
    const query = dialect.sqlToQuery(
      seedEnrichmentBatchFromRawSql({
        rawPhysicalName: "stg_raw_abc",
        enrichmentPhysicalName: "stg_enr_abc",
        refIdPrefix: "DST-1",
        afterMarioId: "11111111-1111-1111-1111-111111111111",
        limit: 5000,
      }),
    );
    expect(query.sql).toContain(
      `INSERT INTO "stg_enr_abc" ("mario_id", "ref_id") SELECT "mario_id", $1::text || '-' || "mario_row_no" FROM "stg_raw_abc" WHERE "mario_id" > '11111111-1111-1111-1111-111111111111'::uuid ORDER BY "mario_id" LIMIT 5000`,
    );
    expect(query.sql).toContain(
      'max("mario_id"::text) AS last_id FROM inserted',
    );
    expect(query.params).toEqual(["DST-1"]);
  });
});

const GEOM_FROM_SOURCE =
  "ST_SetSRID(CASE WHEN btrim(\"geometry_geojson\") IN ('', 'null') THEN NULL " +
  'WHEN left(btrim("geometry_geojson"), 1) = \'{\' THEN ST_GeomFromGeoJSON("geometry_geojson") ' +
  'ELSE ST_GeomFromText(btrim("geometry_geojson")) END, 4326) ';

describe("staging geometry SQL", () => {
  it("declares geom on the EPSG:4326 grid", () => {
    expect(text(rawGeometryColumnSql())).toBe(
      '"geom" geometry(Geometry, 4326)',
    );
  });

  it("builds geom from GeoJSON or WKT text while casting the other columns", () => {
    expect(
      text(
        insertRawFromLoadSql({
          rawPhysicalName: "stg_raw_abc",
          loadTableName: "stg_load",
          columns: [{ name: "release", pgType: "text" }],
          geometryColumn: "geometry_geojson",
        }),
      ),
    ).toBe(
      'INSERT INTO "stg_raw_abc" ("mario_id", "mario_row_no", "release", "geom") SELECT "mario_id", "mario_row_no", "release", ' +
        GEOM_FROM_SOURCE +
        'FROM "stg_load"',
    );
  });

  it("converts geom in ordered batches after a mario_id", () => {
    const sqlText = text(
      insertRawFromLoadBatchSql({
        rawPhysicalName: "stg_raw_abc",
        loadTableName: "stg_load",
        columns: [{ name: "release", pgType: "text" }],
        geometryColumn: "geometry_geojson",
        afterMarioId: "11111111-1111-1111-1111-111111111111",
        limit: 5000,
      }),
    );
    expect(sqlText).toContain(
      'INSERT INTO "stg_raw_abc" ("mario_id", "mario_row_no", "release", "geom") SELECT "mario_id", "mario_row_no", "release", ' +
        GEOM_FROM_SOURCE +
        'FROM "stg_load" WHERE "mario_id" > \'11111111-1111-1111-1111-111111111111\'::uuid ' +
        'ORDER BY "mario_id" LIMIT 5000',
    );
    expect(sqlText).toContain('max("mario_id"::text) AS last_id FROM inserted');
  });

  it("indexes geom with GiST for per-tile envelope filters", () => {
    expect(text(rawGeometryIndexSql("stg_raw_abc"))).toBe(
      'CREATE INDEX "stg_raw_abc_geom_gist" ON "stg_raw_abc" USING gist ("geom")',
    );
  });
});

describe("staging column typing SQL", () => {
  it("turns a value that does not fit an integer into NULL instead of failing", () => {
    expect(text(castFromTextSql("area", "bigint"))).toBe(
      `CASE WHEN btrim("area") ~ '^[-+]?[0-9]{1,18}$' THEN btrim("area")::bigint END`,
    );
  });

  it("copies text columns as they are", () => {
    expect(text(castFromTextSql("name", "text"))).toBe('"name"');
  });

  it("gives text a trigram index and other types a btree", () => {
    expect(
      text(
        rawColumnIndexSql("stg_raw_abc", { name: "name", pgType: "text" }, 0),
      ),
    ).toBe(
      'CREATE INDEX "stg_raw_abc_c0_trgm" ON "stg_raw_abc" USING gin ("name" gin_trgm_ops)',
    );
    expect(
      text(
        rawColumnIndexSql("stg_raw_abc", { name: "area", pgType: "bigint" }, 1),
      ),
    ).toBe('CREATE INDEX "stg_raw_abc_c1_btree" ON "stg_raw_abc" ("area")');
  });
});

describe("staging load statements", () => {
  it("creates the raw and enrichment tables from allowlisted types", () => {
    expect(
      text(
        createRawTableSql({
          physicalName: "stg_raw_abc",
          columns: [{ name: "release", pgType: "text", nullable: false }],
          withGeometry: true,
        }),
      ),
    ).toBe(
      'CREATE TABLE "stg_raw_abc" ("mario_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "mario_row_no" bigint NOT NULL, "release" text NOT NULL, "geom" geometry(Geometry, 4326))',
    );
    const work = text(
      createEnrichmentTableSql({
        physicalName: "stg_enr_abc",
        rawPhysicalName: "stg_raw_abc",
        columns: [{ name: "road_name", pgType: "NoSuchType", nullable: true }],
      }),
    );
    expect(work).toContain(
      `"row_id" text PRIMARY KEY DEFAULT gen_system_id('WRK')`,
    );
    expect(work).toContain(
      '"mario_id" uuid NOT NULL REFERENCES "stg_raw_abc" ("mario_id")',
    );
    expect(work).toContain('UNIQUE ("mario_id", "instance_no")');
    expect(work).toContain(`"entity_status" text NOT NULL DEFAULT 'untagged'`);
    expect(work).toContain('"road_name" text, CONSTRAINT');
  });

  it("loads text through a temp table that drops on commit", () => {
    expect(text(createLoadTableSql("stg_load", ["release"]))).toBe(
      'CREATE TEMP TABLE "stg_load" ("mario_id" uuid DEFAULT gen_random_uuid(), "mario_row_no" bigint GENERATED ALWAYS AS IDENTITY, "release" text) ON COMMIT DROP',
    );
    expect(text(copyLoadTableSql("stg_load", ["release"]))).toBe(
      `COPY "stg_load" ("release") FROM STDIN WITH (FORMAT csv, NULL '')`,
    );
    expect(
      text(copyLoadTableSql("stg_load", ["release"], { header: true })),
    ).toBe(
      `COPY "stg_load" ("release") FROM STDIN WITH (FORMAT csv, HEADER true, NULL '')`,
    );
  });

  it("counts, analyzes, and drops by a checked identifier", () => {
    expect(text(countStagingRowsSql("stg_raw_abc"))).toBe(
      'SELECT count(*)::text AS count FROM "stg_raw_abc"',
    );
    expect(text(countWorkApprovalSql("stg_enr_abc"))).toBe(
      'SELECT count(*) FILTER (WHERE "approved_at" IS NOT NULL)::text AS approved, count(*) FILTER (WHERE "approved_at" IS NULL)::text AS in_progress FROM "stg_enr_abc"',
    );
    expect(text(analyzeStagingTableSql("stg_raw_abc"))).toBe(
      'ANALYZE "stg_raw_abc"',
    );
    expect(text(dropStagingTableSql("stg_raw_abc"))).toBe(
      'DROP TABLE IF EXISTS "stg_raw_abc" CASCADE',
    );
  });
});
