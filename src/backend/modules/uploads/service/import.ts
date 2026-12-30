import "server-only";

import { after } from "next/server";

import { ConflictError, ValidationError } from "@/core/errors";
import { requireIdempotencyKey } from "@/core/http/idempotency";
import { assertRateLimit } from "@/core/http/rate-limit";
import {
  createIngestionRun,
  findIngestionRunByIdempotency,
  requireUploadCapability,
  type RunDto,
} from "@/modules/runs/public";

import * as repo from "../repository";
import type { ImportResponse } from "../schemas";
import { resumeImportJobIfIdle } from "./import-job";
import { requireOwnedUpload } from "./shared";

function toImportResponse(run: RunDto, uploadId: string): ImportResponse {
  if (!run.dataset_id) {
    throw new ValidationError("Ingestion run is missing dataset_id");
  }
  return {
    run_id: run.id,
    dataset_id: run.dataset_id,
    upload_id: uploadId,
  };
}

function scheduleImportJob(runId: string, uploadId: string): void {
  after(() => {
    resumeImportJobIfIdle(runId, uploadId);
  });
}

async function resumeExistingImportRun(input: {
  request: Request;
  uploadId: string;
  idempotencyKey: string;
}): Promise<ImportResponse | null> {
  const existing = await findIngestionRunByIdempotency({
    request: input.request,
    idempotencyKey: input.idempotencyKey,
  });
  if (!existing || existing.subject_id !== input.uploadId) {
    return null;
  }
  scheduleImportJob(existing.id, input.uploadId);
  return toImportResponse(existing, input.uploadId);
}

async function revertImportClaim(
  uploadId: string,
  datasetId: string | null,
): Promise<void> {
  await repo.updateUpload(uploadId, {
    status: datasetId ? "configured" : "failed",
  });
}

async function requireSelectedLayer(uploadId: string): Promise<void> {
  const layers = await repo.listLayers(uploadId);
  if (!layers.some((layer) => layer.selected)) {
    throw new ValidationError("Select at least one layer before import");
  }
}

export async function startImport(
  request: Request,
  uploadId: string,
): Promise<ImportResponse> {
  const { user, upload } = await requireOwnedUpload(request, uploadId);
  await assertRateLimit({
    bucket: "ingestion.import",
    key: user.id,
    limit: 10,
    windowMs: 60_000,
  });

  if (!upload.datasetId || !upload.catalogId) {
    throw new ValidationError(
      "Associate the upload with a Catalog before import",
    );
  }
  await requireUploadCapability(request, upload.catalogId);

  await requireSelectedLayer(uploadId);
  const idempotencyKey = requireIdempotencyKey(request);

  const existingResponse = await resumeExistingImportRun({
    request,
    uploadId,
    idempotencyKey,
  });
  if (existingResponse) {
    return existingResponse;
  }

  const claimed = await repo.claimUploadForImport(uploadId);
  if (!claimed) {
    const raced = await resumeExistingImportRun({
      request,
      uploadId,
      idempotencyKey,
    });
    if (raced) {
      return raced;
    }
    throw new ConflictError("Import already in progress for this upload");
  }

  try {
    const run = await createIngestionRun({
      request,
      idempotencyKey,
      datasetId: upload.datasetId,
      subjectId: uploadId,
    });
    scheduleImportJob(run.id, uploadId);
    return toImportResponse(run, uploadId);
  } catch (error) {
    await revertImportClaim(uploadId, upload.datasetId).catch(() => undefined);
    throw error;
  }
}
