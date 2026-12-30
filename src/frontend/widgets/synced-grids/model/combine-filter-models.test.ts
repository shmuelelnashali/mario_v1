import { describe, expect, it } from "vitest";

import {
  combineFilterModels,
  hasSharedFilterDiverged,
} from "./combine-filter-models";

const cityFilter = { filterType: "text", type: "equals", filter: "north" };
const tagFilter = { filterType: "text", type: "blank" };
const idFilter = { filterType: "text", type: "contains", filter: "01" };

describe("combineFilterModels", () => {
  it("merges the peer's filters with the grid's own", () => {
    expect(
      combineFilterModels({ tag: tagFilter }, { city: cityFilter }),
    ).toEqual({ tag: tagFilter, city: cityFilter });
  });

  it("lets the grid's own filter win on a shared column", () => {
    const stale = { filterType: "text", type: "contains", filter: "old" };
    expect(
      combineFilterModels({ mario_id: stale }, { mario_id: idFilter }),
    ).toEqual({ mario_id: idFilter });
  });

  it("falls back to the peer model when the grid has none", () => {
    expect(combineFilterModels({ tag: tagFilter }, null)).toEqual({
      tag: tagFilter,
    });
  });

  it("ignores an Advanced Filter model", () => {
    const advanced = {
      filterType: "join" as const,
      type: "AND" as const,
      conditions: [],
    };
    expect(combineFilterModels({ tag: tagFilter }, advanced)).toEqual({
      tag: tagFilter,
    });
  });
});

describe("hasSharedFilterDiverged", () => {
  it("is false when neither grid filters the column", () => {
    expect(
      hasSharedFilterDiverged(
        { city: cityFilter },
        { tag: tagFilter },
        "mario_id",
      ),
    ).toBe(false);
  });

  it("is true when only one grid filters the column", () => {
    expect(
      hasSharedFilterDiverged({ mario_id: idFilter }, {}, "mario_id"),
    ).toBe(true);
    expect(
      hasSharedFilterDiverged({}, { mario_id: idFilter }, "mario_id"),
    ).toBe(true);
  });

  it("is false when both grids already agree", () => {
    expect(
      hasSharedFilterDiverged(
        { mario_id: idFilter },
        { mario_id: { ...idFilter } },
        "mario_id",
      ),
    ).toBe(false);
  });
});
