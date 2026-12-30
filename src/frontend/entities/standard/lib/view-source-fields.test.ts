import { describe, expect, it } from "vitest";

import {
  collectViewSourceFields,
  isGeometryField,
  viewVersionFieldKeys,
} from "./view-source-fields";
import { makeCatalogView } from "../../../../../tests/msw/rules-fixtures";
import {
  makeViewDefinition,
  makeViewField,
} from "../../../../../tests/msw/view-source-fixtures";

describe("view source fields", () => {
  it("keeps known, non-translated fields of the chosen tables", () => {
    const sources = collectViewSourceFields({
      tableIds: ["A"],
      tableFields: [
        makeViewField("A", "name"),
        makeViewField("A", "name_trnsltr"),
        makeViewField("A", "alias", { physical_name: "ALIAS_TRNSLTR" }),
        makeViewField("A", "unknown"),
        makeViewField("B", "name"),
      ],
      definitions: ["name", "name_trnsltr", "alias"].map(makeViewDefinition),
    });
    expect(
      sources.map(({ tableId, key, label }) => [tableId, key, label]),
    ).toEqual([["A", "name", "Label name"]]);
  });

  it("recognizes geometry fields and orders version fields", () => {
    expect(isGeometryField({ dataType: "wkt" })).toBe(true);
    expect(isGeometryField({ dataType: "text" })).toBe(false);
    expect(
      viewVersionFieldKeys({
        ...makeCatalogView().latest_version,
        fields: [
          { field_key: "b", sort_order: 1 },
          { field_key: "a", sort_order: 0 },
        ],
      }),
    ).toEqual(["a", "b"]);
  });
});
