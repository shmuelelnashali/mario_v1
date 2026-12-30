import { describe, expect, it } from "vitest";

import type { SaveCatalogViewBody } from "../../schemas";
import {
  validateViewSave,
  type ViewSaveField,
} from "../../service/views-validate";

const fields: ViewSaveField[] = [
  { key: "entity_id", physicalName: "entity_id", dataType: "guid" },
  {
    key: "last_update_mizpe",
    physicalName: "last_update_mizpe",
    dataType: "date",
  },
  { key: "updated", physicalName: "last_update_mizpe", dataType: "date" },
  { key: "shape", physicalName: "shape", dataType: "wkt" },
  { key: "name_trnsltr", physicalName: "name_trnsltr", dataType: "text" },
];

const valid: SaveCatalogViewBody = {
  name: "ROADS_VIEW",
  alias: "Roads",
  description: null,
  table_ids: ["CTB-1"],
  field_keys: ["entity_id", "last_update_mizpe", "shape"],
  geometry_field_key: "shape",
  sql_text: "CREATE VIEW ROADS_VIEW AS SELECT 1",
};

function codes(overrides: Partial<SaveCatalogViewBody>) {
  return validateViewSave({
    body: { ...valid, ...overrides },
    activeTableIds: ["CTB-1"],
    availableFields: fields,
  }).map((issue) => issue.message);
}

describe("validateViewSave", () => {
  it("accepts a complete query", () => {
    expect(codes({})).toEqual([]);
  });

  it("requires an upper-case name ending with _VIEW", () => {
    expect(codes({ name: "roads_VIEW" })).toContain("name_invalid");
    expect(codes({ name: "ROADS" })).toContain("name_suffix");
  });

  it("requires the SQL to start with CREATE VIEW", () => {
    expect(codes({ sql_text: "SELECT 1" })).toEqual(["sql_not_create_view"]);
    expect(
      codes({ sql_text: "CREATE OR REPLACE VIEW ROADS_VIEW AS SELECT 1" }),
    ).toEqual(["sql_not_create_view"]);
    expect(
      codes({ sql_text: "\n create  view roads_view as select 1" }),
    ).toEqual([]);
  });

  it("requires the SQL object name to match the query name", () => {
    expect(codes({ sql_text: "CREATE VIEW OTHER_VIEW AS SELECT 1" })).toEqual([
      "sql_name_mismatch",
    ]);
    expect(codes({ sql_text: 'CREATE VIEW "roads_view" AS SELECT 1' })).toEqual(
      ["sql_name_mismatch"],
    );
    expect(codes({ sql_text: "CREATE VIEW ;" })).toEqual(["sql_name_mismatch"]);
    expect(
      codes({ sql_text: 'CREATE VIEW OWNER."ROADS_VIEW" (A) AS SELECT 1' }),
    ).toEqual([]);
  });

  it("rejects a blank alias and unavailable or repeated tables", () => {
    expect(codes({ alias: "  " })).toEqual(["alias_required"]);
    expect(codes({ table_ids: ["CTB-2"] })).toEqual(["table_unavailable"]);
    expect(codes({ table_ids: ["CTB-1", "CTB-1"] })).toEqual([
      "table_unavailable",
    ]);
  });

  it("rejects unavailable, repeated, and translated fields", () => {
    for (const extra of ["missing", "shape", "name_trnsltr"]) {
      expect(codes({ field_keys: [...valid.field_keys, extra] })).toEqual([
        "field_unavailable",
      ]);
    }
  });

  it("requires the mandatory fields and a selected geometry field", () => {
    expect(codes({ field_keys: ["entity_id", "shape"] })).toEqual([
      "required_fields",
    ]);
    expect(codes({ field_keys: ["entity_id", "updated", "shape"] })).toEqual([
      "required_fields",
    ]);
    expect(codes({ geometry_field_key: "entity_id" })).toEqual([
      "geometry_invalid",
    ]);
  });
});
