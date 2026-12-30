import "server-only";

import { dirname } from "node:path";

import { NotFoundError } from "@/core/errors";
import { requireUserFromRequest } from "@/modules/identity/public";
import { findLatestIngestionRunIdByUpload } from "@/modules/runs/public";

import * as repo from "../repository";
import type { UploadResponse } from "../schemas";
import { readUploadMeasurement } from "./upload-measurement";

export async function requireOwnedUpload(request: Request, uploadId: string) {
  const user = await requireUserFromRequest(request);
  const upload = await repo.findUploadById(uploadId);
  if (!upload) {
    throw new NotFoundError("Upload not found");
  }
  if (upload.uploadedBy !== user.id && !user.isSuperAdmin) {
    throw new NotFoundError("Upload not found");
  }
  return { user, upload };
}

export function uploadWorkDir(tempPath: string): string {
  return dirname(tempPath);
}

export function toUploadResponse(
  upload: NonNullable<Awaited<ReturnType<typeof repo.findUploadById>>>,
  extras?: {
    layers?: UploadResponse["layers"];
    runId?: string | null;
  },
): UploadResponse {
  const inspect = readUploadMeasurement(upload.id);
  return {
    upload_id: upload.id,
    original_file_name: upload.originalFileName,
    size_bytes: upload.sizeBytes,
    detected_format: upload.detectedFormat as
      "csv" | "json" | "xlsx" | "shp" | "gdb" | null,
    status: upload.status,
    checksum_sha256: upload.checksumSha256,
    dataset_id: upload.datasetId,
    catalog_id: upload.catalogId,
    layers: extras?.layers ?? [],
    run_id: extras?.runId ?? null,
    inspect_loaded: inspect?.loaded ?? null,
    inspect_total: inspect?.total ?? null,
  };
}

export async function toUploadResumeResponse(
  upload: NonNullable<Awaited<ReturnType<typeof repo.findUploadById>>>,
): Promise<UploadResponse> {
  const layers = await repo.listLayers(upload.id);
  const runId = await findLatestIngestionRunIdByUpload(upload.id);
  return toUploadResponse(upload, {
    runId,
    layers: layers.map((layer) => ({
      key: layer.sourceLayerKey,
      display_name: layer.displayName,
      selected: layer.selected,
      imported_rows: layer.importedRows,
      column_config: layer.columnConfig ?? null,
    })),
  });
}
