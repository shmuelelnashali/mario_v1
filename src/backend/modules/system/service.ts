import "server-only";

import { assertStoresReady, StoreNotReadyError } from "@/core/db/guards";
import { logger } from "@/core/observability/logger";

import { SystemNotReadyError } from "./errors";
import type { HealthResponse, ReadyResponse } from "./schemas";

export function getHealth(): HealthResponse {
  return {
    status: "ok",
    checked_at: new Date().toISOString(),
  };
}

export async function getReady(): Promise<ReadyResponse> {
  try {
    await assertStoresReady();
  } catch (error) {
    if (error instanceof StoreNotReadyError) {
      logger.warn(
        { store: error.store, detail: error.message },
        "Readiness check failed",
      );
    } else {
      logger.error(
        {
          err:
            error instanceof Error
              ? { name: error.name, message: error.message }
              : { message: String(error) },
        },
        "Readiness check failed unexpectedly",
      );
    }
    // Do not expose raw driver/store messages to clients.
    throw new SystemNotReadyError("One or more data stores are unavailable");
  }

  return {
    ready: true,
    checked_at: new Date().toISOString(),
  };
}
