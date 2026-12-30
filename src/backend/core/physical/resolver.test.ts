import { describe, expect, it } from "vitest";

import { pairStagingTables } from "./resolver";

function table(
  kind: "raw" | "enrichment",
  physicalName: string,
  createdAt: string,
) {
  return { kind, physicalName, createdAt: new Date(createdAt) };
}

describe("pairStagingTables", () => {
  it("pairs tables that share an import suffix", () => {
    expect(
      pairStagingTables([
        table("raw", "stg_raw_aaa", "2026-01-01T00:00:00.000Z"),
        table("enrichment", "stg_enr_aaa", "2026-01-01T00:00:01.000Z"),
      ]),
    ).toEqual({
      rawTable: "stg_raw_aaa",
      enrichmentTable: "stg_enr_aaa",
    });
  });

  it("does not join the latest raw table with a newer enrichment from another import", () => {
    expect(
      pairStagingTables([
        table("raw", "stg_raw_first", "2026-01-01T00:00:00.000Z"),
        table("raw", "stg_raw_second", "2026-01-01T00:00:01.000Z"),
        table("enrichment", "stg_enr_second", "2026-01-01T00:00:02.000Z"),
        table("enrichment", "stg_enr_first", "2026-01-01T00:00:03.000Z"),
      ]),
    ).toEqual({
      rawTable: "stg_raw_first",
      enrichmentTable: "stg_enr_first",
    });
  });

  it("returns null when no raw table matches the enrichment suffix", () => {
    expect(
      pairStagingTables([
        table("raw", "stg_raw_aaa", "2026-01-01T00:00:00.000Z"),
        table("enrichment", "stg_enr_bbb", "2026-01-01T00:00:01.000Z"),
      ]),
    ).toBeNull();
  });
});
