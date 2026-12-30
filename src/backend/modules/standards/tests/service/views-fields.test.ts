import { describe, expect, it } from "vitest";

import {
  collectSourceColumns,
  isViewFieldUsable,
} from "../../service/views-fields";

describe("views fields", () => {
  it("leaves out transliterated companions by key or physical name", () => {
    expect(isViewFieldUsable({ key: "name", physicalName: "name" })).toBe(true);
    expect(
      isViewFieldUsable({ key: "name_trnsltr", physicalName: "name" }),
    ).toBe(false);
    expect(
      isViewFieldUsable({ key: "name", physicalName: "NAME_TRNSLTR" }),
    ).toBe(false);
  });

  it("records the source column of each selected field per table", () => {
    const source = (table: string, key: string, physical = key) => ({
      catalog_table_id: table,
      field_key: key,
      physical_name: physical,
    });
    expect(
      collectSourceColumns({
        tableIds: ["CTB-2", "CTB-1"],
        fieldKeys: ["city", "name"],
        sources: [
          source("CTB-1", "name"),
          source("CTB-1", "city", "town"),
          source("CTB-2", "name"),
          source("CTB-2", "city", "city_trnsltr"),
          source("CTB-2", "other"),
        ],
      }),
    ).toEqual([
      { table_id: "CTB-2", field_key: "name", physical_name: "name" },
      { table_id: "CTB-1", field_key: "city", physical_name: "town" },
      { table_id: "CTB-1", field_key: "name", physical_name: "name" },
    ]);
  });
});
