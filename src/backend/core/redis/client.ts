import "server-only";

import Redis from "ioredis";

import { loadRedisUrl } from "../config";

let client: Redis | null | undefined;

/**
 * Lazy Redis singleton. Returns null when REDIS_URL is unset (degraded mode).
 * Uses loadRedisUrl only — does not require full AppConfig (S3/JWT/etc.).
 * Callers must treat null as "use in-memory / skip cache", never as outage.
 */
export function getRedisClient(): Redis | null {
  if (client !== undefined) {
    return client;
  }

  const url = loadRedisUrl();
  if (!url) {
    client = null;
    return client;
  }

  client = new Redis(url, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    lazyConnect: true,
  });
  return client;
}
