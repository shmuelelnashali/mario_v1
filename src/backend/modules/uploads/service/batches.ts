import "server-only";

import { NotFoundError, ValidationError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { requireUserFromRequest } from "@/modules/identity/public";

import * as repo from "../repository";
import type { CreateUploadBatchBody, UploadBatchResponse } from "../schemas";

function toBatchResponse(
  row: NonNullable<Awaited<ReturnType<typeof repo.findUploadBatchById>>>,
): UploadBatchResponse {
  return {
    batch_id: row.id,
    name: row.name,
    uploaded_by: row.uploadedBy,
    catalog_id: row.catalogId,
    file_count: row.fileCount,
    created_at: row.createdAt.toISOString(),
  };
}

export async function createUploadBatch(
  request: Request,
  body: CreateUploadBatchBody,
): Promise<UploadBatchResponse> {
  const user = await requireUserFromRequest(request);
  const row = await repo.insertUploadBatch({
    id: createSystemId("BAT"),
    name: body.name?.trim() || "Upload",
    uploadedBy: user.id,
    catalogId: body.catalog_id ?? null,
    fileCount: 0,
  });
  if (!row) {
    throw new Error("Failed to persist upload batch");
  }
  return toBatchResponse(row);
}

export async function requireOwnedUploadBatch(
  request: Request,
  batchId: string,
) {
  const user = await requireUserFromRequest(request);
  const batch = await repo.findUploadBatchById(batchId);
  if (!batch) {
    throw new NotFoundError("Upload batch not found");
  }
  if (batch.uploadedBy !== user.id && !user.isSuperAdmin) {
    throw new NotFoundError("Upload batch not found");
  }
  return { user, batch };
}

/** Attach a newly stored file to its batch and refresh the batch name. */
export async function attachUploadToBatch(input: {
  batchId: string;
  uploadedBy: string;
  fileName: string;
  catalogId?: string | null;
}): Promise<void> {
  const batch = await repo.findUploadBatchById(input.batchId);
  if (!batch || batch.uploadedBy !== input.uploadedBy) {
    throw new NotFoundError("Upload batch not found");
  }
  if (
    input.catalogId &&
    batch.catalogId &&
    batch.catalogId !== input.catalogId
  ) {
    throw new ValidationError(
      "Upload batch is already associated with a catalog",
    );
  }
  const updated = await repo.incrementUploadBatchFileCount(input.batchId);
  if (!updated) {
    throw new Error("Failed to update upload batch");
  }
  await repo.updateUploadBatch(input.batchId, {
    name: updated.fileCount === 1 ? input.fileName : batch.name,
    catalogId: input.catalogId ?? batch.catalogId,
  });
}

export async function syncBatchCatalog(
  batchId: string | null,
  catalogId: string,
): Promise<void> {
  if (!batchId) {
    return;
  }
  const batch = await repo.findUploadBatchById(batchId);
  if (!batch) {
    return;
  }
  if (batch.catalogId && batch.catalogId !== catalogId) {
    throw new ValidationError(
      "Upload batch is already associated with a catalog",
    );
  }
  await repo.updateUploadBatch(batchId, { catalogId });
}

export async function releaseUploadFromBatch(
  batchId: string | null,
): Promise<void> {
  if (!batchId) {
    return;
  }
  const remaining = await repo.listUploadsByBatchId(batchId);
  if (remaining.length === 0) {
    await repo.deleteUploadBatchById(batchId);
    return;
  }
  const first = remaining[0];
  if (!first) {
    return;
  }
  await repo.updateUploadBatch(batchId, {
    fileCount: remaining.length,
    name: first.originalFileName,
  });
}
