import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { ValidationError } from "../errors";

import {
  stagingAreaSql,
  stagingEnrichmentSql,
  stagingFilterTargetSql,
  stagingGeometrySql,
  stagingHasWorkRowSql,
  parseStagingCursor,
  stagingBoundSql,
  stagingCursorSql,
  stagingJoinSql,
  stagingOrderSql,
  stagingRawIdSql,
  stagingRawSql,
  stagingRowIdSql,
  stagingSelectSql,
} from "./staging-query";

const dialect = new PgDialect();

function text(fragment: Parameters<PgDialect["sqlToQuery"]>[0]): string {
  return dialect.sqlToQuery(fragment).sql;
}

describe("staging working-view SQL", () => {
  it("joins raw to the work table on mario_id under fixed aliases", () => {
    expect(
      text(
        stagingJoinSql({
          rawTable: "stg_raw_abc",
          enrichmentTable: "stg_enr_abc",
        }),
      ),
    ).toBe(
      '"stg_enr_abc" AS "e" JOIN "stg_raw_abc" AS "r" ON "r"."mario_id" = "e"."mario_id"',
    );
  });

  it("bounds rows by a (mario_id, instance) cursor, as parameters", () => {
    const marioId = "11111111-1111-1111-1111-111111111111";
    const query = dialect.sqlToQuery(
      stagingBoundSql({
        op: ">",
        cursor: parseStagingCursor(`${marioId}:2`),
      }),
    );

    expect(query.sql).toBe(
      '("e"."mario_id", "e"."instance_no") > ($1::uuid, $2::smallint) AND "r"."mario_id" >= $3::uuid',
    );
    expect(query.params).toEqual([marioId, 2, marioId]);
  });

  it("rejects a malformed cursor", () => {
    expect(() => parseStagingCursor("id-1")).toThrow("Invalid rows cursor");
  });

  it("orders by raw record, then instance, in either direction", () => {
    expect(text(stagingOrderSql())).toBe(
      '"e"."mario_id" ASC, "e"."instance_no" ASC',
    );
    expect(text(stagingOrderSql("desc"))).toBe(
      '"e"."mario_id" DESC, "e"."instance_no" DESC',
    );
  });

  it("identifies a row by its work row id and a record by mario_id", () => {
    expect(text(stagingRowIdSql())).toBe('"e"."row_id"');
    expect(text(stagingRawIdSql())).toBe('"r"."mario_id"');
    expect(text(stagingCursorSql())).toBe(
      `"e"."mario_id"::text || ':' || "e"."instance_no"`,
    );
  });

  it("names the raw table alone under the raw alias", () => {
    expect(text(stagingRawSql("stg_raw_abc"))).toBe('"stg_raw_abc" AS "r"');
  });

  it("reads geometry from the raw side", () => {
    expect(text(stagingGeometrySql())).toBe('"r"."geom"');
  });

  it("always selects mario_id from raw, as text", () => {
    expect(text(stagingSelectSql("enrichment", "mario_id"))).toBe(
      '"r"."mario_id"::text AS "mario_id"',
    );
  });

  it("selects other columns from their own side", () => {
    expect(text(stagingSelectSql("enrichment", "road_name"))).toBe(
      '"e"."road_name" AS "road_name"',
    );
  });

  it("casts non-text columns for text filters", () => {
    expect(
      text(
        stagingFilterTargetSql("enrichment", {
          name: "signalized",
          kind: "text",
          isTextType: false,
        }),
      ),
    ).toBe('("e"."signalized")::text');
  });

  it("leaves number columns as they are", () => {
    expect(
      text(
        stagingFilterTargetSql("enrichment", {
          name: "length_m",
          kind: "number",
          isTextType: false,
        }),
      ),
    ).toBe('"e"."length_m"');
  });

  it("reads mario_id from raw in the joined view", () => {
    expect(
      text(
        stagingFilterTargetSql("enrichment", {
          name: "mario_id",
          kind: "text",
          isTextType: false,
        }),
      ),
    ).toBe('("r"."mario_id")::text');
  });

  it("reads mario_id from enrichment when counting that table alone", () => {
    expect(
      text(
        stagingFilterTargetSql(
          "enrichment",
          { name: "mario_id", kind: "text", isTextType: false },
          "enrichment",
        ),
      ),
    ).toBe('("e"."mario_id")::text');
  });

  it("intersects the raw geometry with a drawn area read by id", () => {
    const query = dialect.sqlToQuery(stagingAreaSql("ARA-1"));
    expect(query.sql).toBe(
      'ST_Intersects("r"."geom", (SELECT "drawn_areas"."geom" FROM "drawn_areas" WHERE "drawn_areas"."id" = $1))',
    );
    expect(query.params).toEqual(["ARA-1"]);
  });

  it("asks for a work row of the raw row that meets the condition", () => {
    const query = dialect.sqlToQuery(
      stagingHasWorkRowSql("stg_enr_abc", sql`"e"."status" = ${"done"}`),
    );
    expect(query.sql).toBe(
      'EXISTS (SELECT 1 FROM "stg_enr_abc" AS "e" WHERE "e"."mario_id" = "r"."mario_id" AND ("e"."status" = $1))',
    );
    expect(query.params).toEqual(["done"]);
  });

  it("names the enrichment table alone under its join alias", () => {
    expect(text(stagingEnrichmentSql("stg_enr_abc"))).toBe(
      '"stg_enr_abc" AS "e"',
    );
  });

  it("rejects an unsafe identifier", () => {
    expect(() => stagingSelectSql("raw", 'x"; drop table y; --')).toThrow(
      ValidationError,
    );
  });
});
