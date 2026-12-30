import { afterEach, describe, expect, it, vi } from "vitest";

import { RateLimitError } from "../errors";
import {
  assertRateLimit,
  getMemoryRateLimiterForTests,
  MemoryRateLimiter,
  setRateLimiterForTests,
} from "./rate-limit";

vi.mock("../redis/client", () => ({
  getRedisClient: vi.fn(() => ({ status: "ready" })),
}));

import { getRedisClient } from "../redis/client";

describe("MemoryRateLimiter", () => {
  it("allows up to the limit then blocks", async () => {
    const limiter = new MemoryRateLimiter();
    const key = "test:ip";
    const windowMs = 60_000;

    for (let i = 0; i < 3; i += 1) {
      const result = await limiter.consume(key, { limit: 3, windowMs });
      expect(result.isAllowed).toBe(true);
    }

    const blocked = await limiter.consume(key, { limit: 3, windowMs });
    expect(blocked.isAllowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });
});

describe("assertRateLimit", () => {
  afterEach(() => {
    setRateLimiterForTests(null);
    getMemoryRateLimiterForTests().clear();
    vi.mocked(getRedisClient).mockReturnValue({ status: "ready" } as never);
  });

  it("throws RateLimitError after the limit", async () => {
    const limiter = new MemoryRateLimiter();
    setRateLimiterForTests(limiter);

    await assertRateLimit({
      bucket: "auth.login",
      key: "1.2.3.4",
      limit: 2,
      windowMs: 60_000,
    });
    await assertRateLimit({
      bucket: "auth.login",
      key: "1.2.3.4",
      limit: 2,
      windowMs: 60_000,
    });

    await expect(
      assertRateLimit({
        bucket: "auth.login",
        key: "1.2.3.4",
        limit: 2,
        windowMs: 60_000,
      }),
    ).rejects.toBeInstanceOf(RateLimitError);
  });

  it("falls back to memory for auth when Redis throws", async () => {
    setRateLimiterForTests(null);
    vi.mocked(getRedisClient).mockReturnValue({
      status: "ready",
      connect: vi.fn(),
      eval: vi.fn(() => Promise.reject(new Error("redis down"))),
    } as never);

    for (let i = 0; i < 2; i += 1) {
      await assertRateLimit({
        bucket: "auth.login.ip",
        key: "ip:9.9.9.9",
        limit: 2,
        windowMs: 60_000,
        redisFailure: "memory",
      });
    }

    await expect(
      assertRateLimit({
        bucket: "auth.login.ip",
        key: "ip:9.9.9.9",
        limit: 2,
        windowMs: 60_000,
        redisFailure: "memory",
      }),
    ).rejects.toBeInstanceOf(RateLimitError);
  });

  it("fail-opens when redisFailure is degraded", async () => {
    setRateLimiterForTests(null);
    vi.mocked(getRedisClient).mockReturnValue({
      status: "ready",
      connect: vi.fn(),
      eval: vi.fn(() => Promise.reject(new Error("redis down"))),
    } as never);

    const result = await assertRateLimit({
      bucket: "cache.thing",
      key: "x",
      limit: 1,
      windowMs: 60_000,
      redisFailure: "degraded",
    });
    expect(result.isAllowed).toBe(true);
  });
});
