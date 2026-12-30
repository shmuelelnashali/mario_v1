import { describe, expect, it } from "vitest";

import { headerStateOf } from "./header-state";

describe("headerStateOf", () => {
  it("is empty before the first count, so a press adds", () => {
    expect(headerStateOf(null)).toBe("none");
  });

  it("is empty when nothing on screen is selected, whatever is selected elsewhere", () => {
    expect(
      headerStateOf({ selected: 500, selectedMatching: 0, matching: 20 }),
    ).toBe("none");
  });

  it("is partial when some of the filter's rows are selected", () => {
    expect(
      headerStateOf({ selected: 5, selectedMatching: 5, matching: 20 }),
    ).toBe("some");
  });

  it("is full when every row the filter matches is selected", () => {
    expect(
      headerStateOf({ selected: 900, selectedMatching: 20, matching: 20 }),
    ).toBe("all");
  });
});
