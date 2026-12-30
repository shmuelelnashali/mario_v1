import { describe, expect, it } from "vitest";

import { assertStoresReady } from "../../src/backend/core/db/guards";

/**
 * Smoke integration: both manage + work Postgres answer.
 * Invoked only via `pnpm test-integration` after DSN env checks.
 */
describe("postgres stores", () => {
  it("assertStoresReady succeeds against live manage + work", async () => {
    await expect(assertStoresReady()).resolves.toBeUndefined();
  });
});
