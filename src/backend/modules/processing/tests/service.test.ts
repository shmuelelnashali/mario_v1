import { describe, expect, it } from "vitest";

import {
  getTransformItem,
  listTransformItems,
  parseTransformParams,
} from "../service";

describe("transforms catalog", () => {
  it("lists runnable and non-runnable entries", () => {
    const items = listTransformItems();
    expect(items.some((item) => item.key === "trim_text" && item.runs)).toBe(
      true,
    );
    expect(getTransformItem("geocoder")?.runs).toBe(false);
    expect(getTransformItem("translator")?.runs).toBe(false);
  });

  it("parses join and xy params", () => {
    expect(
      parseTransformParams("join_generic_columns", {
        separator: "-",
        columns: ["a", "b"],
      }),
    ).toEqual({ separator: "-", columns: ["a", "b"] });
    expect(
      parseTransformParams("xy_to_wkt", {
        x_column: "x",
        y_column: "y",
        srid: 4326,
      }),
    ).toMatchObject({ x_column: "x", y_column: "y", srid: 4326 });
  });
});
