import type { UploadByteProgress } from "../lib/upload-progress";
import {
  isSupportedUploadFile,
  uploadFileExtensionLabel,
} from "../lib/file-metadata";

export type UploadBatchItemStatus =
  | "pending"
  | "downloading"
  | "uploading"
  | "inspecting"
  | "inspected"
  | "importing"
  | "completed"
  | "failed";

export type UploadBatchItem = {
  id: string;
  file: File | null;
  name: string;
  sizeBytes: number;
  extensionLabel: string;
  supported: boolean;
  selected: boolean;
  status: UploadBatchItemStatus;
  uploadId: string | null;
  datasetId: string | null;
  runId: string | null;
  error: string | null;
  uploadProgress: UploadByteProgress | null;
  inspectProgress: UploadByteProgress | null;
};

export const UPLOAD_BATCH_LIMIT = 20;
export const INSPECT_BATCH_LIMIT = 30;
export const IMPORT_BATCH_LIMIT = 10;

export function createUploadBatchItems(
  files: readonly File[],
): UploadBatchItem[] {
  return files.map((file) => {
    const isSupported = isSupportedUploadFile(file.name);
    return {
      id: crypto.randomUUID(),
      file,
      name: file.name,
      sizeBytes: file.size,
      extensionLabel: uploadFileExtensionLabel(file.name),
      supported: isSupported,
      selected: isSupported,
      status: "pending",
      uploadId: null,
      datasetId: null,
      runId: null,
      error: null,
      uploadProgress: null,
      inspectProgress: null,
    };
  });
}

/** A layer pulled from a file service: no local file, CSV once downloaded. */
export function createFileServiceBatchItem(label: string): UploadBatchItem {
  return {
    id: crypto.randomUUID(),
    file: null,
    name: label,
    sizeBytes: 0,
    extensionLabel: "CSV",
    supported: true,
    selected: true,
    status: "downloading",
    uploadId: null,
    datasetId: null,
    runId: null,
    error: null,
    uploadProgress: null,
    inspectProgress: null,
  };
}

export function parseUploadIdsParam(value: string | null): string[] {
  if (!value) {
    return [];
  }
  return value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function uploadIdsParam(
  items: readonly UploadBatchItem[],
): string | null {
  const ids = items
    .map((item) => item.uploadId)
    .filter((id): id is string => Boolean(id));
  return ids.length > 0 ? ids.join(",") : null;
}
