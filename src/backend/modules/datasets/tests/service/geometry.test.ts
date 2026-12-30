import { describe, expect, it } from "vitest";

import { lastPointWkt } from "../../service/geometry";

describe("lastPointWkt", () => {
  it("returns the last vertex of a LINESTRING as a POINT", () => {
    expect(lastPointWkt("LINESTRING(0 0, 1.5 2, 3 -4.25)")).toBe(
      "POINT(3 -4.25)",
    );
  });

  it("is case-insensitive and tolerates whitespace before the paren", () => {
    expect(lastPointWkt("linestring (10 20, 30 40 )")).toBe("POINT(30 40)");
  });

  it("returns null for non-line geometries", () => {
    expect(lastPointWkt("POINT(1 2)")).toBeNull();
    expect(lastPointWkt("POLYGON((0 0, 1 1, 1 0, 0 0))")).toBeNull();
  });

  it("returns null when no coordinate pair can be read", () => {
    expect(lastPointWkt("LINESTRING EMPTY")).toBeNull();
    expect(lastPointWkt("")).toBeNull();
  });
});
