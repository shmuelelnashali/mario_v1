import "server-only";

import { logger } from "@/core/observability/logger";

import * as repo from "../repository";
import type { RunRow } from "./access";

export const SUGGESTION_OPERATIONS = [
  "table_assignment",
  "column_suggestion",
  "value_suggestion",
  "column_fill",
  "selection_edit",
  "validate",
] as const;

/**
 * Rules runs (routing, fill, validation) execute inside the server process, so a restart leaves them
 * `queued`/`running` forever. One with no progress for this long is dead.
 * Imports resume instead (see resumeImportJobIfIdle).
 */
const STALE_RUN_MS = 15 * 60 * 1000;

export async function settleIfStale(row: RunRow): Promise<RunRow> {
  const isSuggestion = (SUGGESTION_OPERATIONS as readonly string[]).includes(
    row.operationType,
  );
  const isActive = row.status === "queued" || row.status === "running";
  const isFresh = Date.now() - row.updatedAt.getTime() < STALE_RUN_MS;
  if (!isSuggestion || !isActive || isFresh) {
    return row;
  }
  logger.warn({ run_id: row.id }, "Settling stale run as failed");
  const settled = await repo.updateRun(row.id, {
    status: "failed",
    errorMessage: "Run interrupted before completion; start a new run",
    finishedAt: new Date(),
  });
  return settled ?? row;
}
