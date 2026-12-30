import { describe, expect, it } from "vitest";

import { matchesFieldSearch, moveKey } from "./field-list";

describe("field list", () => {
  it("filters by key, label, or physical name", () => {
    const field = { key: "city", label: "Town", physicalName: "place" };
    expect(matchesFieldSearch(field, " ")).toBe(true);
    expect(matchesFieldSearch(field, "CITY")).toBe(true);
    expect(matchesFieldSearch(field, "town")).toBe(true);
    expect(matchesFieldSearch(field, "place")).toBe(true);
    expect(matchesFieldSearch(field, "zzz")).toBe(false);
  });

  it("reorders keys and ignores moves outside the list", () => {
    expect(moveKey(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveKey(["a", "b"], 0, 0)).toEqual(["a", "b"]);
    expect(moveKey(["a", "b"], -1, 0)).toEqual(["a", "b"]);
    expect(moveKey(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveKey(["a", "b"], 0, 2)).toEqual(["a", "b"]);
  });
});
