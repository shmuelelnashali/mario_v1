import { describe, expect, it } from "vitest";

import { fetchSystemHealth } from "./health";

describe("fetchSystemHealth", () => {
  it("returns health payload from the OpenAPI client", async () => {
    const health = await fetchSystemHealth();
    expect(health.status).toBe("ok");
    expect(health.checked_at).toBe("2026-01-01T00:00:00.000Z");
  });
});
