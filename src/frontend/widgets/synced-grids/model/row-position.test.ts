import { describe, expect, it } from "vitest";

import { pageOfRow } from "./row-position";

describe("pageOfRow", () => {
  it("puts the last row of a page on that page", () => {
    expect(pageOfRow(99, 100)).toBe(0);
  });

  it("puts the first row of the next page on the next page", () => {
    expect(pageOfRow(100, 100)).toBe(1);
  });
});
