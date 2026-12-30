import "server-only";

import { isUniqueViolation } from "@/core/db/pg-errors";
import { ConflictError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { logger } from "@/core/observability/logger";

import * as repo from "../repository";
import type { RunDto } from "../schemas";
import { assertSameRequest, type RunRow } from "./access";
import { toDto } from "./dto";
import { settleIfStale, SUGGESTION_OPERATIONS } from "./stale";

export type SuggestionOperation = (typeof SUGGESTION_OPERATIONS)[number];

export type RunHooks = {
  /** Call between batches: records progress, throws when cancel was asked. */
  checkpoint: (progress: number) => Promise<void>;
};

export type RunExecutor = (hooks: RunHooks) => Promise<Record<string, unknown>>;

class RunCancelledError extends Error {}

type SuggestionRunInput = {
  userId: string;
  operationType: SuggestionOperation;
  datasetId: string;
  idempotencyKey: string;
  requestBody: Record<string, unknown>;
  execute: RunExecutor;
};

async function replayed(
  input: SuggestionRunInput,
): Promise<{ dto: RunDto; created: boolean } | null> {
  const existing = await repo.findRunByIdempotency(
    input.userId,
    input.idempotencyKey,
  );
  if (!existing) return null;
  assertSameRequest(existing, input);
  return { dto: toDto(await settleIfStale(existing)), created: false };
}

/** One rules run (routing, fill or validation) at a time per Dataset: two would fight over the rows. */
async function assertDatasetIdle(datasetId: string): Promise<void> {
  const active = await repo.findActiveRunForDataset(
    datasetId,
    SUGGESTION_OPERATIONS,
  );
  if (!active) return;
  const settled = await settleIfStale(active);
  if (settled.status === "queued" || settled.status === "running") {
    throw new ConflictError("A rules run is already active on the Dataset");
  }
}

async function insert(input: SuggestionRunInput): Promise<RunRow> {
  const row = await repo.insertRun({
    id: createSystemId("RUN"),
    operationType: input.operationType,
    idempotencyKey: input.idempotencyKey,
    createdBy: input.userId,
    datasetId: input.datasetId,
    requestBody: input.requestBody,
  });
  if (!row) throw new Error("Failed to create run");
  return row;
}

async function finish(
  runId: string,
  patch: Parameters<typeof repo.updateRun>[1],
): Promise<void> {
  await repo.updateRun(runId, { ...patch, finishedAt: new Date() });
}

async function runInBackground(
  runId: string,
  execute: RunExecutor,
): Promise<void> {
  const checkpoint = async (progress: number) => {
    const row = await repo.updateRun(runId, {
      status: "running",
      progress: Math.max(0, Math.min(99, Math.round(progress))),
    });
    if (row?.cancelRequested) throw new RunCancelledError();
  };
  try {
    await repo.updateRun(runId, { startedAt: new Date() });
    await checkpoint(0);
    const result = await execute({ checkpoint });
    await finish(runId, { status: "completed", progress: 100, result });
  } catch (error) {
    if (error instanceof RunCancelledError) {
      await finish(runId, { status: "cancelled" });
      return;
    }
    // Persist a safe client message; log the real cause server-side only.
    logger.error({ run_id: runId, err: error }, "Suggestion run failed");
    try {
      await finish(runId, {
        status: "failed",
        errorMessage: "Run failed; retry or start a new run",
      });
    } catch (statusError) {
      // Status write failed; settleIfStale() recovers the run on next read.
      logger.error(
        { run_id: runId, err: statusError },
        "Failed to mark run as failed",
      );
    }
  }
}

/** Callers must already have authorized the actor on the Dataset. */
export async function createOrReuseRun(
  input: SuggestionRunInput,
): Promise<{ dto: RunDto; created: boolean }> {
  const existing = await replayed(input);
  if (existing) return existing;
  await assertDatasetIdle(input.datasetId);

  let row: RunRow;
  try {
    row = await insert(input);
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await replayed(input);
      if (raced) return raced;
    }
    throw error;
  }
  // Fire-and-forget within the process; clients poll or stream the run.
  void runInBackground(row.id, input.execute);
  return { dto: toDto(row), created: true };
}

/**
 * Where one kind of run stands on a Dataset: the result of its latest
 * completed run, and the run still going, if any.
 */
export async function datasetRunState(
  datasetId: string,
  operationType: SuggestionOperation,
): Promise<{ lastResult: unknown; activeRunId: string | null }> {
  const [last, active] = await Promise.all([
    repo.findLatestCompletedRunForDataset(datasetId, operationType),
    repo.findActiveRunForDataset(datasetId, [operationType]),
  ]);
  const settled = active ? await settleIfStale(active) : null;
  const isActive =
    settled?.status === "queued" || settled?.status === "running";
  return {
    lastResult: last?.result ?? null,
    activeRunId: isActive && settled ? settled.id : null,
  };
}
