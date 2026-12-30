import { configureApiClient, isProblem } from "@/shared/api/client";
import {
  associateIngestionUpload,
  createIngestionUpload,
  createIngestionUploadBatch,
  deleteIngestionUpload,
  getIngestionUpload,
  importIngestionUpload,
  inspectIngestionUpload,
} from "@/shared/api/generated";
import { copy } from "@/shared/copy";
import { hebrewCsvStructureMessage } from "../lib/csv-structure-error";
import type { UploadResumeSnapshot } from "../model/wizard";
import { createUploadProgressFetch } from "./upload-with-progress";
import type { UploadProgressHandler } from "./upload-with-progress";

function ingestionErrorMessage(error: unknown, fallback: string): string {
  if (isProblem(error)) {
    if (error.detail === "Unsupported file extension") {
      return copy.upload.unsupportedExtension;
    }
    if (
      error.detail ===
      "Unsupported ZIP archive. Upload CSV, JSON, XLSX, SHP, or GDB."
    ) {
      return copy.upload.unsupportedZip;
    }
    if (
      error.detail ===
      "The catalog needs an active table with at least one field before uploads"
    ) {
      return copy.upload.catalogNotReady;
    }
    const csvStructure = hebrewCsvStructureMessage(error.detail);
    if (csvStructure) {
      return csvStructure;
    }
    if (error.detail) {
      return error.detail;
    }
  }
  return fallback;
}

export type UploadFileOptions = {
  signal?: AbortSignal;
  onProgress?: UploadProgressHandler;
};

export async function createUploadBatch(name?: string) {
  configureApiClient();
  const { data, error } = await createIngestionUploadBatch({
    body: name ? { name } : {},
  });
  if (error || !data) {
    throw new Error(ingestionErrorMessage(error, copy.upload.uploadFailed));
  }
  return data;
}

export async function uploadFile(
  file: File,
  batchId: string,
  options?: UploadFileOptions,
) {
  configureApiClient();
  const { data, error } = await createIngestionUpload({
    body: { file },
    query: { batch_id: batchId },
    signal: options?.signal,
    ...(options?.onProgress
      ? { fetch: createUploadProgressFetch(options.onProgress) }
      : {}),
  });
  if (error || !data) {
    throw new Error(ingestionErrorMessage(error, copy.upload.uploadFailed));
  }
  return data;
}

export async function fetchUpload(uploadId: string): Promise<
  UploadResumeSnapshot & {
    upload_id: string;
    original_file_name: string;
    size_bytes: number;
    detected_format: string | null;
    checksum_sha256: string | null;
    inspect_loaded: number | null;
    inspect_total: number | null;
  }
> {
  configureApiClient();
  const { data, error } = await getIngestionUpload({
    path: { uploadId },
  });
  if (error || !data) {
    throw new Error(ingestionErrorMessage(error, copy.upload.inspectFailed));
  }
  return {
    ...data,
    inspect_loaded: data.inspect_loaded ?? null,
    inspect_total: data.inspect_total ?? null,
    layers: (data.layers ?? []).map((layer) => ({
      key: layer.key,
      display_name: layer.display_name,
      selected: layer.selected,
      imported_rows: layer.imported_rows ?? null,
      column_config: layer.column_config ?? null,
    })),
  };
}

export async function inspectUpload(uploadId: string, signal?: AbortSignal) {
  const { data, error } = await inspectIngestionUpload({
    path: { uploadId },
    signal,
  });
  if (error || !data) {
    throw new Error(ingestionErrorMessage(error, copy.upload.inspectFailed));
  }
  return data;
}

export async function discardUpload(uploadId: string): Promise<void> {
  configureApiClient();
  const { error } = await deleteIngestionUpload({
    path: { uploadId },
  });
  if (!error) {
    return;
  }
  if (isProblem(error) && error.status === 404) {
    return;
  }
  throw new Error(ingestionErrorMessage(error, copy.upload.discardFailed));
}

export async function associateUpload(uploadId: string, catalogId: string) {
  const { data, error } = await associateIngestionUpload({
    path: { uploadId },
    body: { catalog_id: catalogId },
  });
  if (error || !data) {
    throw new Error(
      ingestionErrorMessage(error, copy.upload.associationFailed),
    );
  }
  return data as { dataset_id: string };
}

export async function startImport(uploadId: string) {
  const idempotencyKey = crypto.randomUUID();
  const { data, error } = await importIngestionUpload({
    path: { uploadId },
    headers: { "Idempotency-Key": idempotencyKey },
  });
  if (error || !data) {
    throw new Error("Import failed to start");
  }
  return data;
}
