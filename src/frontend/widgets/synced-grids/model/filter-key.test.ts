import { describe, expect, it } from "vitest";

import { filterKey } from "./filter-key";

const city = {
  filterType: "text" as const,
  type: "equals" as const,
  filter: "x",
};
const tag = { filterType: "text" as const, type: "blank" as const };

describe("filterKey", () => {
  it("gives the same key whatever order the columns were merged in", () => {
    expect(filterKey({ city, tag })).toBe(filterKey({ tag, city }));
  });

  it("gives different keys to different filters", () => {
    expect(filterKey({ city })).not.toBe(filterKey({ tag }));
  });
});
