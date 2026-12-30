import { beforeEach, describe, expect, it, vi } from "vitest";

const assertStoresReady = vi.hoisted(() => vi.fn());
const loggerWarn = vi.hoisted(() => vi.fn());
const loggerError = vi.hoisted(() => vi.fn());

vi.mock("@/core/db/guards", () => {
  class StoreNotReadyError extends Error {
    readonly store: "manage" | "work";

    constructor(store: "manage" | "work", detail: string) {
      super(`${store} PG not ready: ${detail}`);
      this.name = "StoreNotReadyError";
      this.store = store;
    }
  }

  return { assertStoresReady, StoreNotReadyError };
});

vi.mock("@/core/observability/logger", () => ({
  logger: { warn: loggerWarn, error: loggerError },
}));

import { StoreNotReadyError } from "@/core/db/guards";

import { SystemNotReadyError } from "../errors";
import { getHealth, getReady } from "../service";

describe("system service", () => {
  beforeEach(() => {
    assertStoresReady.mockReset();
    loggerWarn.mockReset();
    loggerError.mockReset();
  });

  it("returns health with checked_at", () => {
    const health = getHealth();
    expect(health.status).toBe("ok");
    expect(health.checked_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("returns ready when stores respond", async () => {
    assertStoresReady.mockResolvedValue(undefined);
    const ready = await getReady();
    expect(ready).toEqual({
      ready: true,
      checked_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
  });

  it("maps store failures to SystemNotReadyError", async () => {
    assertStoresReady.mockRejectedValue(
      new StoreNotReadyError("manage", "connection refused"),
    );
    await expect(getReady()).rejects.toBeInstanceOf(SystemNotReadyError);
    expect(loggerWarn).toHaveBeenCalledOnce();
  });

  it("maps unexpected readiness errors without leaking detail", async () => {
    assertStoresReady.mockRejectedValue(new Error("boom"));
    await expect(getReady()).rejects.toThrow(
      "One or more data stores are unavailable",
    );
    expect(loggerError).toHaveBeenCalledOnce();
  });
});
