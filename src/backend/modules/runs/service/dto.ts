import "server-only";

import type { RunDto } from "../schemas";
import type { RunRow } from "./access";

export function toDto(row: RunRow): RunDto {
  return {
    id: row.id,
    operation_type: row.operationType,
    status: row.status as RunDto["status"],
    progress: row.progress,
    stage: row.stage,
    error_message: row.errorMessage,
    cancel_requested: row.cancelRequested,
    dataset_id: row.datasetId,
    result: (row.result as Record<string, unknown> | null) ?? null,
    subject_id: row.subjectId,
    created_by: row.createdBy,
    created_at: row.createdAt.toISOString(),
    started_at: row.startedAt ? row.startedAt.toISOString() : null,
    finished_at: row.finishedAt ? row.finishedAt.toISOString() : null,
  };
}
