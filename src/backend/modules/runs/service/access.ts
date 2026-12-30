import "server-only";

import { ConflictError, NotFoundError } from "@/core/errors";
import { getDataset } from "@/modules/datasets/public";
import {
  assertCanForRequest,
  requireUserFromRequest,
} from "@/modules/identity/public";

import * as repo from "../repository";

export type RunRow = NonNullable<Awaited<ReturnType<typeof repo.findRunById>>>;

/**
 * The run, for its creator, a Super Admin, or a member holding `action` on the
 * catalog of the run's Dataset. Anyone else learns nothing about it.
 */
export async function requireRunAccess(
  request: Request,
  runId: string,
  action: "view_datasets" | "update_table",
): Promise<RunRow> {
  const user = await requireUserFromRequest(request);
  const row = await repo.findRunById(runId);
  if (!row) {
    throw new NotFoundError("Run not found");
  }
  if (row.createdBy === user.id || user.isSuperAdmin) {
    return row;
  }
  const dataset = row.datasetId ? await getDataset(row.datasetId) : null;
  if (!dataset) {
    throw new NotFoundError("Run not found");
  }
  await assertCanForRequest(request, {
    type: "particular",
    // Stopping a publish takes the permission that started it.
    action:
      action === "update_table" && row.operationType === "publish"
        ? "publish"
        : action,
    catalogId: dataset.catalog_id,
  });
  return row;
}

/** An idempotency key replays one request; reusing it for another is a 409. */
export function assertSameRequest(
  existing: {
    operationType: string;
    datasetId?: string | null;
    subjectId?: string | null;
  },
  request: {
    operationType: string;
    datasetId?: string;
    subjectId?: string;
  },
): void {
  const isSame =
    existing.operationType === request.operationType &&
    (request.datasetId === undefined ||
      existing.datasetId === request.datasetId) &&
    (request.subjectId === undefined ||
      existing.subjectId === request.subjectId);
  if (!isSame) {
    throw new ConflictError(
      "Idempotency-Key was already used for a different request",
    );
  }
}
