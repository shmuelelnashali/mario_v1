import "server-only";

import { sql } from "drizzle-orm";

import type { ManageDb } from "./manage";
import { getManageDb } from "./manage";
import type { WorkDb } from "./work";
import { getWorkDb } from "./work";

const DEFAULT_PING_TIMEOUT_MS = 2_000;

export class StoreNotReadyError extends Error {
  readonly store: "manage" | "work";

  constructor(store: "manage" | "work", detail: string) {
    super(`${store} PG not ready: ${detail}`);
    this.name = "StoreNotReadyError";
    this.store = store;
  }
}

export function assertReady(isReady: boolean, message: string): void {
  if (!isReady) {
    throw new Error(message);
  }
}

async function pingDb(
  store: "manage" | "work",
  db: ManageDb | WorkDb,
  timeoutMs: number,
): Promise<void> {
  const ping = db.execute(sql`SELECT 1`);

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      ping,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new StoreNotReadyError(
              store,
              `ping timed out after ${timeoutMs}ms`,
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } catch (error) {
    void ping.catch(() => undefined);
    if (error instanceof StoreNotReadyError) {
      throw error;
    }
    const detail = error instanceof Error ? error.message : "unknown error";
    throw new StoreNotReadyError(store, detail);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

/** Fail fast when manage or work Postgres cannot be reached. */
export async function assertStoresReady(
  timeoutMs: number = DEFAULT_PING_TIMEOUT_MS,
): Promise<void> {
  await pingDb("manage", getManageDb(), timeoutMs);
  await pingDb("work", getWorkDb(), timeoutMs);
}
