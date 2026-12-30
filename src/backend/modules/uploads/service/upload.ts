import "server-only";

import type { Readable } from "node:stream";

import { loadConfig } from "@/core/config";
import { ConflictError, ValidationError } from "@/core/errors";
import { readMultipartFile } from "@/core/http/multipart";
import { assertRateLimit } from "@/core/http/rate-limit";
import { createSystemId } from "@/core/ids";
import {
  ensureUploadTempRoot,
  removeUploadTempDir,
  writeUploadTempFile,
} from "@/core/storage/temp";
import { requireUserFromRequest } from "@/modules/identity/public";

import * as repo from "../repository";
import type { UploadResponse } from "../schemas";
import {
  attachUploadToBatch,
  releaseUploadFromBatch,
  requireOwnedUploadBatch,
} from "./batches";
import {
  requireOwnedUpload,
  toUploadResponse,
  toUploadResumeResponse,
} from "./shared";

const PRE_IMPORT_UPLOAD_STATUSES = new Set([
  "downloading",
  "download_failed",
  "uploaded",
  "inspected",
  "configured",
  "failed",
]);

const ALLOWED_EXTENSIONS = new Set([
  ".csv",
  ".tsv",
  ".json",
  ".geojson",
  ".xlsx",
  ".xls",
  ".zip",
  ".shp",
  ".gdb.zip",
]);

function hasAllowedExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  if (ALLOWED_EXTENSIONS.has(lower.slice(lower.lastIndexOf(".")))) {
    return true;
  }
  return lower.endsWith(".gdb.zip");
}

function discardMultipartFile(stream: Readable): void {
  stream.on("error", () => {});
  stream.destroy();
}

export async function createUpload(request: Request): Promise<UploadResponse> {
  const user = await requireUserFromRequest(request);
  await assertRateLimit({
    bucket: "ingestion.upload",
    key: user.id,
    limit: 20,
    windowMs: 60_000,
  });

  const config = loadConfig();
  const part = await readMultipartFile(request, {
    maxBytes: config.uploadMaxBytes,
  });
  if (!hasAllowedExtension(part.fileName)) {
    discardMultipartFile(part.stream);
    throw new ValidationError("Unsupported file extension");
  }

  const batchId = new URL(request.url).searchParams.get("batch_id")?.trim();
  if (!batchId) {
    throw new ValidationError("batch_id is required");
  }
  await requireOwnedUploadBatch(request, batchId);

  await ensureUploadTempRoot();
  const uploadId = createSystemId("UPL");
  try {
    const written = await writeUploadTempFile({
      uploadId,
      fileName: part.fileName,
      stream: part.stream,
      maxBytes: config.uploadMaxBytes,
    });
    const row = await repo.insertUpload({
      id: uploadId,
      originalFileName: part.fileName,
      sizeBytes: written.sizeBytes,
      checksumSha256: written.checksumSha256,
      tempPath: written.tempPath,
      uploadedBy: user.id,
      batchId,
    });
    if (!row) {
      throw new Error("Failed to persist upload");
    }
    await attachUploadToBatch({
      batchId,
      uploadedBy: user.id,
      fileName: part.fileName,
    });
    return toUploadResponse(row);
  } catch (error) {
    await removeUploadTempDir(uploadId);
    throw error;
  }
}

export async function getUpload(
  request: Request,
  uploadId: string,
): Promise<UploadResponse> {
  const { upload } = await requireOwnedUpload(request, uploadId);
  return toUploadResumeResponse(upload);
}

export async function discardUpload(
  request: Request,
  uploadId: string,
): Promise<{ ok: true }> {
  const { upload } = await requireOwnedUpload(request, uploadId);
  if (!PRE_IMPORT_UPLOAD_STATUSES.has(upload.status)) {
    throw new ConflictError(
      `Upload cannot be discarded while status is ${upload.status}`,
    );
  }
  await removeUploadTempDir(uploadId);
  await repo.deleteUploadById(uploadId);
  await releaseUploadFromBatch(upload.batchId);
  return { ok: true };
}
