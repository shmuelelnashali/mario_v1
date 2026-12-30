import { describe, expect, it } from "vitest";

import { quoteIdent } from "./identifiers";

describe("staging preview SQL safety", () => {
  it("quotes mario_id and table names for ORDER BY / FROM", () => {
    expect(quoteIdent("mario_id")).toBe('"mario_id"');
    expect(quoteIdent("stg_raw_abc123")).toBe('"stg_raw_abc123"');
    expect(() => quoteIdent('stg_raw"; DROP TABLE')).toThrow();
  });
});
