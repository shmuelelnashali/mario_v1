import "server-only";

import { NotFoundError, ValidationError } from "@/core/errors";
import {
  createSseResponse,
  encodeSseEvent,
  type RunSseEvent,
} from "@/core/http/sse";
import { createSystemId } from "@/core/ids";
import { withManageUow } from "@/core/db/uow";
import type { ManageTx } from "@/core/db/uow";
import {
  assertCanForRequest,
  requireUserFromRequest,
} from "@/modules/identity/public";

import * as repo from "../repository/index";
import { assertSameRequest, requireRunAccess } from "./access";
import { toDto } from "./dto";
import { settleIfStale } from "./stale";
import type { RunDto } from "../schemas";
import { attachRunMeasurement } from "./run-measurement";
import { subscribeCoalescedMeasurement } from "./coalesced-measurement";

export async function createIngestionRun(input: {
  request: Request;
  idempotencyKey: string;
  datasetId: string;
  subjectId: string;
}): Promise<RunDto> {
  if (!input.idempotencyKey.trim()) {
    throw new ValidationError("Idempotency-Key is required");
  }
  const user = await requireUserFromRequest(input.request);

  return withManageUow(async (client) => {
    const existing = await repo.findRunByIdempotency(
      user.id,
      input.idempotencyKey,
      client,
    );
    if (existing) {
      assertSameRequest(existing, {
        operationType: "ingestion_import",
        subjectId: input.subjectId,
      });
      return toDto(existing);
    }
    const row = await repo.insertRun(
      {
        id: createSystemId("RUN"),
        operationType: "ingestion_import",
        idempotencyKey: input.idempotencyKey,
        createdBy: user.id,
        datasetId: input.datasetId,
        subjectId: input.subjectId,
      },
      client,
    );
    if (!row) {
      throw new Error("Failed to create run");
    }
    return toDto(row);
  });
}

/**
 * Looks up an existing ingestion run by idempotency key without inserting.
 * Used by startImport to short-circuit or recover races without creating a second run.
 */
export async function findIngestionRunByIdempotency(input: {
  request: Request;
  idempotencyKey: string;
}): Promise<RunDto | null> {
  const key = input.idempotencyKey.trim();
  if (!key) {
    return null;
  }
  const user = await requireUserFromRequest(input.request);
  const existing = await repo.findRunByIdempotency(user.id, key);
  return existing ? toDto(existing) : null;
}

export async function getRun(request: Request, runId: string): Promise<RunDto> {
  const row = await requireRunAccess(request, runId, "view_datasets");
  await resumeIngestionJob(row);
  return toDto(await settleIfStale(row));
}

async function resumeIngestionJob(row: {
  id: string;
  operationType: string;
  status: string;
  subjectId: string | null;
}): Promise<void> {
  if (row.operationType !== "ingestion_import" || !row.subjectId) {
    return;
  }
  if (row.status !== "queued" && row.status !== "running") {
    return;
  }
  const { resumeImportJobIfIdle } = await import("@/modules/uploads/public");
  resumeImportJobIfIdle(row.id, row.subjectId);
}

/** Latest ingestion_import run for an upload (`subject_id`). */
export async function findLatestIngestionRunIdByUpload(
  uploadId: string,
): Promise<string | null> {
  const row = await repo.findLatestRunBySubject(uploadId, "ingestion_import");
  return row?.id ?? null;
}

export async function cancelRun(
  request: Request,
  runId: string,
): Promise<RunDto> {
  await requireRunAccess(request, runId, "update_table");
  const updated = await repo.updateRun(runId, { cancelRequested: true });
  if (!updated) {
    throw new NotFoundError("Run not found");
  }
  return toDto(updated);
}

export async function markRunRunning(runId: string): Promise<void> {
  await repo.updateRun(runId, {
    status: "running",
    startedAt: new Date(),
    stage: "starting",
    progress: 1,
  });
}

export async function updateRunProgress(input: {
  runId: string;
  progress: number;
  stage: string;
}): Promise<void> {
  await repo.updateRun(input.runId, {
    progress: input.progress,
    stage: input.stage,
    status: "running",
  });
}

export async function completeRun(runId: string): Promise<void> {
  await repo.updateRun(runId, {
    status: "completed",
    progress: 100,
    stage: "done",
    finishedAt: new Date(),
    errorMessage: null,
  });
}

export async function failRun(runId: string, message: string): Promise<void> {
  await repo.updateRun(runId, {
    status: "failed",
    errorMessage: message,
    finishedAt: new Date(),
  });
}

function eventTypeForStatus(status: string): RunSseEvent["type"] {
  if (status === "completed") {
    return "completed";
  }
  if (status === "failed") {
    return "failed";
  }
  return "progress";
}

async function importedRowsForRun(row: {
  operationType: string;
  subjectId: string | null;
  stage: string | null;
}): Promise<number | null> {
  if (row.operationType !== "ingestion_import" || !row.subjectId) {
    return null;
  }
  const { importedRowsForStage } = await import("@/modules/uploads/public");
  return importedRowsForStage(row.subjectId, row.stage);
}

async function runProgressEvent(
  row: NonNullable<Awaited<ReturnType<typeof repo.findRunById>>>,
): Promise<RunSseEvent> {
  const importedRows = await importedRowsForRun(row);
  const event: RunSseEvent = {
    type: eventTypeForStatus(row.status),
    run_id: row.id,
    progress: row.progress,
    stage: row.stage,
    status: row.status,
    error_message: row.errorMessage,
    dataset_id: row.datasetId,
  };
  const withRows =
    importedRows === null ? event : { ...event, imported_rows: importedRows };
  return attachRunMeasurement(withRows, row.id);
}

export async function isCancelRequested(runId: string): Promise<boolean> {
  const row = await repo.findRunById(runId);
  return row?.cancelRequested === true;
}

export async function streamRunEvents(
  request: Request,
  runId: string,
): Promise<Response> {
  await getRun(request, runId);
  const encoder = new TextEncoder();
  let isClosed = false;
  let unsubscribeMeasurement = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const push = (event: RunSseEvent) => {
        if (isClosed) {
          return;
        }
        controller.enqueue(encoder.encode(encodeSseEvent(event)));
      };

      const closeStream = () => {
        if (isClosed) {
          return;
        }
        isClosed = true;
        unsubscribeMeasurement();
        controller.close();
      };

      unsubscribeMeasurement = subscribeCoalescedMeasurement(
        runId,
        async () => {
          const row = await repo.findRunById(runId);
          if (!row || isClosed) {
            return;
          }
          push(await runProgressEvent(row));
        },
      );

      const tick = async () => {
        const current = await repo.findRunById(runId);
        if (current) {
          await resumeIngestionJob(current);
        }
        while (!isClosed) {
          if (request.signal.aborted) {
            closeStream();
            return;
          }
          const row = await repo.findRunById(runId);
          if (!row) {
            closeStream();
            return;
          }
          push(await runProgressEvent(row));
          if (
            row.status === "completed" ||
            row.status === "failed" ||
            row.status === "cancelled"
          ) {
            closeStream();
            return;
          }
          push({
            type: "heartbeat",
            run_id: row.id,
            progress: row.progress,
            stage: row.stage,
            status: row.status,
          });
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      };

      void tick();
    },
    cancel() {
      isClosed = true;
      unsubscribeMeasurement();
    },
  });

  return createSseResponse(stream);
}

/** Used by ingestion when associating — ensures upload permission path is available. */
export async function requireUploadCapability(
  request: Request,
  catalogId: string,
) {
  return assertCanForRequest(request, {
    type: "particular",
    action: "upload",
    catalogId,
  });
}

/** Removes every Run of a Dataset — part of deleting the Dataset itself. */
export async function deleteRunsForDataset(
  datasetId: string,
  client?: ManageTx,
): Promise<void> {
  await repo.deleteRunsByDataset(datasetId, client);
}

export {
  createPublishRun,
  isPublishRunReplay,
  markRunCancelled,
} from "./publish-runs";
export {
  createOrReuseRun,
  datasetRunState,
  type RunExecutor,
  type RunHooks,
  type SuggestionOperation,
} from "./suggestion-runs";
