import { describe, expect, it } from "vitest";

import { isUniqueViolation } from "./pg-errors";

describe("isUniqueViolation", () => {
  it("detects bare pg codes", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isUniqueViolation({ code: "23503" })).toBe(false);
  });

  it("detects Drizzle-wrapped unique violations", () => {
    expect(
      isUniqueViolation({
        message: "Failed query",
        cause: { code: "23505", constraint: "field_definitions_key_uidx" },
      }),
    ).toBe(true);
  });

  it("rejects unrelated values", () => {
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation(new Error("nope"))).toBe(false);
  });
});
