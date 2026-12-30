import { describe, expect, it } from "vitest";

import { indexStepCount } from "./staging";

describe("indexStepCount", () => {
  it("counts a column index, a geometry index, and analyze", () => {
    expect(indexStepCount(2, false)).toBe(3);
    expect(indexStepCount(2, true)).toBe(4);
    expect(indexStepCount(0, false)).toBe(1);
  });
});
