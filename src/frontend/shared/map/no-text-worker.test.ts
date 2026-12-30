import { describe, expect, it } from "vitest";

import { create } from "./no-text-worker";

describe("no-text-worker", () => {
  it("says how to enable map text instead of failing silently", () => {
    expect(() => create()).toThrow(/remove its alias from next\.config\.ts/);
  });
});
