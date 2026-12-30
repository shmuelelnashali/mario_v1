import { describe, expect, it } from "vitest";

import { formatProperty } from "./format-property";

describe("formatProperty", () => {
  it("shows a dash for an empty cell", () => {
    expect(formatProperty(null)).toBe("—");
  });

  it("shows numbers as they are", () => {
    expect(formatProperty(12.5)).toBe("12.5");
  });

  it("shows a nested value as JSON", () => {
    expect(formatProperty({ a: 1 })).toBe('{"a":1}');
  });
});
