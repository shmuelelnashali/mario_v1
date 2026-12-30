import { describe, expect, it } from "vitest";

import { buildViewDetails } from "./view-details";
import { makeCatalogView } from "../../../../../tests/msw/rules-fixtures";
import {
  makeViewDefinition as definition,
  makeViewField as field,
  makeViewTable as table,
} from "../../../../../tests/msw/view-source-fixtures";

function version(
  overrides: Partial<ReturnType<typeof makeCatalogView>["latest_version"]>,
) {
  return { ...makeCatalogView().latest_version, ...overrides };
}

describe("buildViewDetails", () => {
  it("splits selected fields from the remaining layer fields", () => {
    const details = buildViewDetails({
      version: version({
        table_ids: ["A", "GONE"],
        geometry_field_key: "shape",
        fields: [
          { field_key: "shape", sort_order: 1 },
          { field_key: "name", sort_order: 0 },
          { field_key: "removed", sort_order: 2 },
        ],
      }),
      tables: [table("A"), table("B")],
      tableFields: [
        field("A", "name"),
        field("A", "other", {
          data_type: "wkt",
          type_params: { geometry_type: "point" },
        }),
        field("A", "shape", {
          data_type: "wkt",
          type_params: { geometry_type: "line" },
        }),
        field("A", "name_trnsltr"),
        field("A", "alias", { physical_name: "ALIAS_TRNSLTR" }),
        field("A", "unknown"),
        field("B", "name"),
      ],
      definitions: ["name", "other", "shape", "name_trnsltr", "alias"].map(
        definition,
      ),
    });

    expect(details.layers).toEqual([
      { id: "A", name: "Table A", geometryType: "line" },
      { id: "GONE", name: "GONE", geometryType: null },
    ]);
    expect(details.included).toEqual([
      { key: "name", label: "Label name", dataType: "text" },
      { key: "shape", label: "Label shape", dataType: "wkt" },
      { key: "removed", label: "removed", dataType: null },
    ]);
    expect(details.excluded).toEqual([
      { key: "other", label: "Label other", dataType: "wkt" },
    ]);
    expect(details.mismatches).toEqual([]);
  });

  it("reports a selected field whose type differs between layers", () => {
    const details = buildViewDetails({
      version: version({
        table_ids: ["A", "B"],
        fields: [{ field_key: "code", sort_order: 0 }],
      }),
      tables: [table("A")],
      tableFields: [
        field("A", "code", { data_type: "text" }),
        field("B", "code", { data_type: "long" }),
        field("B", "shape", { data_type: "wkt" }),
      ],
      definitions: ["code", "shape"].map(definition),
    });

    expect(details.layers[1]?.geometryType).toBe("any");
    expect(details.mismatches).toEqual([
      {
        key: "code",
        label: "Label code",
        sources: [
          { tableId: "A", tableName: "Table A", dataType: "text" },
          { tableId: "B", tableName: "B", dataType: "long" },
        ],
      },
    ]);
  });
});
