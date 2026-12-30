import "server-only";

import type Redis from "ioredis";

import { RateLimitError } from "../errors";
import { logger } from "../observability/logger";
import { getRedisClient } from "../redis/client";

export type RateLimitConsumeInput = {
  limit: number;
  windowMs: number;
};

export type RateLimitConsumeResult = {
  isAllowed: boolean;
  remaining: number;
  resetAt: number;
  limit: number;
};

export type RateLimiter = {
  consume(
    key: string,
    input: RateLimitConsumeInput,
  ): Promise<RateLimitConsumeResult>;
};

type MemoryBucket = {
  count: number;
  resetAt: number;
};

const MAX_MEMORY_BUCKETS = 10_000;

export class MemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, MemoryBucket>();

  consume(
    key: string,
    input: RateLimitConsumeInput,
  ): Promise<RateLimitConsumeResult> {
    const now = Date.now();
    this.evictExpired(now);

    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      const resetAt = now + input.windowMs;
      this.buckets.set(key, { count: 1, resetAt });
      this.enforceCap();
      return Promise.resolve({
        isAllowed: true,
        remaining: Math.max(0, input.limit - 1),
        resetAt,
        limit: input.limit,
      });
    }

    existing.count += 1;
    const isAllowed = existing.count <= input.limit;
    return Promise.resolve({
      isAllowed,
      remaining: Math.max(0, input.limit - existing.count),
      resetAt: existing.resetAt,
      limit: input.limit,
    });
  }

  /** Test helper */
  clear(): void {
    this.buckets.clear();
  }

  private evictExpired(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }

  private enforceCap(): void {
    while (this.buckets.size > MAX_MEMORY_BUCKETS) {
      const oldest = this.buckets.keys().next().value;
      if (oldest === undefined) {
        return;
      }
      this.buckets.delete(oldest);
    }
  }
}

const INCR_EXPIRE_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("PTTL", KEYS[1])
return { current, ttl }
`;

class RedisRateLimiter implements RateLimiter {
  private readonly redis: Redis;

  constructor(redis: Redis) {
    this.redis = redis;
  }

  async consume(
    key: string,
    input: RateLimitConsumeInput,
  ): Promise<RateLimitConsumeResult> {
    await this.ensureConnected();
    const result = (await this.redis.eval(
      INCR_EXPIRE_LUA,
      1,
      key,
      String(input.windowMs),
    )) as [number, number];

    const count = Number(result[0]);
    const ttlMs = Number(result[1]);
    const resetAt =
      ttlMs > 0 ? Date.now() + ttlMs : Date.now() + input.windowMs;
    const isAllowed = count <= input.limit;

    return {
      isAllowed,
      remaining: Math.max(0, input.limit - count),
      resetAt,
      limit: input.limit,
    };
  }

  private async ensureConnected(): Promise<void> {
    if (this.redis.status === "wait" || this.redis.status === "end") {
      await this.redis.connect();
    }
  }
}

const memoryFallback = new MemoryRateLimiter();

let overrideLimiter: RateLimiter | null = null;

/** Test helper — inject a limiter (or null to restore default resolution). */
export function setRateLimiterForTests(limiter: RateLimiter | null): void {
  overrideLimiter = limiter;
}

export function getMemoryRateLimiterForTests(): MemoryRateLimiter {
  return memoryFallback;
}

function allowDegraded(input: RateLimitConsumeInput): RateLimitConsumeResult {
  return {
    isAllowed: true,
    remaining: input.limit,
    resetAt: Date.now() + input.windowMs,
    limit: input.limit,
  };
}

/**
 * What to do when Redis is configured but unavailable.
 * - `degraded`: allow the request (default for non-auth paths).
 * - `memory`: keep limiting via process-local memory (auth MUST use this).
 */
export type RedisFailureMode = "degraded" | "memory";

export type AssertRateLimitInput = {
  /** Logical bucket name, e.g. "auth.login" */
  bucket: string;
  /** Subject key, e.g. client IP or email hash */
  key: string;
  limit: number;
  windowMs: number;
  /** Default: degraded. Auth buckets must pass `memory`. */
  redisFailure?: RedisFailureMode;
};

/**
 * Consume one unit from the rate-limit bucket.
 * Throws RateLimitError (429) when exceeded.
 *
 * When REDIS_URL is unset, memory is the counter store.
 * When Redis is configured it is preferred; on Redis errors the
 * `redisFailure` policy applies (auth → memory, others → degraded).
 */
export async function assertRateLimit(
  input: AssertRateLimitInput,
): Promise<RateLimitConsumeResult> {
  const redisKey = `rl:${input.bucket}:${input.key}`;
  const consumeInput = { limit: input.limit, windowMs: input.windowMs };
  const redisFailure = input.redisFailure ?? "degraded";

  if (overrideLimiter) {
    return finalize(await overrideLimiter.consume(redisKey, consumeInput));
  }

  const redis = getRedisClient();
  if (!redis) {
    return finalize(await memoryFallback.consume(redisKey, consumeInput));
  }

  try {
    if (redis.status === "wait" || redis.status === "end") {
      await redis.connect();
    }
    return finalize(
      await new RedisRateLimiter(redis).consume(redisKey, consumeInput),
    );
  } catch (error) {
    if (error instanceof RateLimitError) {
      throw error;
    }
    return handleRedisFailure({
      error,
      bucket: input.bucket,
      redisKey,
      consumeInput,
      redisFailure,
    });
  }
}

async function handleRedisFailure(input: {
  error: unknown;
  bucket: string;
  redisKey: string;
  consumeInput: RateLimitConsumeInput;
  redisFailure: RedisFailureMode;
}): Promise<RateLimitConsumeResult> {
  logger.warn(
    {
      err:
        input.error instanceof Error
          ? input.error.message
          : String(input.error),
      bucket: input.bucket,
      redisFailure: input.redisFailure,
    },
    "Rate limit Redis unavailable; applying redisFailure policy",
  );
  if (input.redisFailure === "memory") {
    return finalize(
      await memoryFallback.consume(input.redisKey, input.consumeInput),
    );
  }
  return allowDegraded(input.consumeInput);
}

function finalize(result: RateLimitConsumeResult): RateLimitConsumeResult {
  if (!result.isAllowed) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((result.resetAt - Date.now()) / 1000),
    );
    throw new RateLimitError({
      retryAfterSeconds,
      limit: result.limit,
      remaining: result.remaining,
    });
  }
  return result;
}
