import { describe, expect, it } from "vitest";

import { parseIfMatchRowVersion } from "./if-match";

describe("parseIfMatchRowVersion", () => {
  it("parses bare, quoted, and weak validators", () => {
    expect(parseIfMatchRowVersion("3")).toBe(3);
    expect(parseIfMatchRowVersion('"3"')).toBe(3);
    expect(parseIfMatchRowVersion('W/"3"')).toBe(3);
  });

  it("returns undefined for missing or invalid values", () => {
    expect(parseIfMatchRowVersion(null)).toBeUndefined();
    expect(parseIfMatchRowVersion("")).toBeUndefined();
    expect(parseIfMatchRowVersion("   ")).toBeUndefined();
    expect(parseIfMatchRowVersion("nope")).toBeUndefined();
  });
});
