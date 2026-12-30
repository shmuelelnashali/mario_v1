import { describe, expect, it } from "vitest";

import { clickTolerance } from "./click-tolerance";

describe("clickTolerance", () => {
  it("allows five pixels at the current resolution", () => {
    expect(clickTolerance(0.0001)).toBeCloseTo(0.0005);
  });

  it("caps the slack at one degree when zoomed far out", () => {
    expect(clickTolerance(0.703125)).toBe(1);
  });
});
