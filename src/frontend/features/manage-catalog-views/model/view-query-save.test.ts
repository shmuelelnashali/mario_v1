import { describe, expect, it } from "vitest";

import { toSaveCatalogViewBody } from "./view-query-save";

describe("toSaveCatalogViewBody", () => {
  it("trims identity text and keeps a filled description", () => {
    const body = toSaveCatalogViewBody({
      name: " ROADS_VIEW ",
      alias: " Roads ",
      description: " Layer ",
      table_ids: ["CTB-TEST-1"],
      field_keys: ["geom"],
      geometry_field_key: "geom",
      sql_text: " CREATE VIEW ROADS_VIEW AS SELECT 1",
    });
    expect(body).toMatchObject({
      name: "ROADS_VIEW",
      alias: "Roads",
      description: "Layer",
      sql_text: " CREATE VIEW ROADS_VIEW AS SELECT 1",
    });
  });
});
