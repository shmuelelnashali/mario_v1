import { describe, expect, it } from "vitest";

import { isValidFieldKey } from "./field-key";

describe("isValidFieldKey", () => {
  it("accepts lowercase snake_case keys up to 63 chars", () => {
    expect(isValidFieldKey("source_id")).toBe(true);
    expect(isValidFieldKey(`a${"b".repeat(62)}`)).toBe(true);
  });

  it("rejects uppercase, leading digits, spaces, and overlong keys", () => {
    expect(isValidFieldKey("Source")).toBe(false);
    expect(isValidFieldKey("1a")).toBe(false);
    expect(isValidFieldKey("a b")).toBe(false);
    expect(isValidFieldKey(`a${"b".repeat(63)}`)).toBe(false);
  });
});
