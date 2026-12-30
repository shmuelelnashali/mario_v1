import { fetchUpload } from "../api/ingestion";
import { uploadFileExtensionLabel } from "../lib/file-metadata";
import type { UploadBatchItem } from "./upload-batch";

type UploadSnapshot = Awaited<ReturnType<typeof fetchUpload>>;

function itemFromSnapshot(snapshot: UploadSnapshot): UploadBatchItem {
  const isInspected = snapshot.status === "inspected";
  const isImporting = snapshot.status === "importing";
  const isCompleted = snapshot.status === "completed";
  const isFailed = snapshot.status === "failed";
  return {
    id: snapshot.upload_id,
    file: null,
    name: snapshot.original_file_name,
    sizeBytes: snapshot.size_bytes,
    extensionLabel: uploadFileExtensionLabel(snapshot.original_file_name),
    supported: true,
    selected: isInspected || isImporting || isCompleted,
    status: isCompleted
      ? "completed"
      : isImporting
        ? "importing"
        : isFailed
          ? "failed"
          : isInspected
            ? "inspected"
            : "pending",
    uploadId: snapshot.upload_id,
    datasetId: snapshot.dataset_id,
    runId: snapshot.run_id,
    error: null,
    uploadProgress: null,
    inspectProgress: null,
  };
}

export async function restoreUploadBatch(
  uploadIds: readonly string[],
): Promise<UploadBatchItem[]> {
  const snapshots = await Promise.all(
    uploadIds.map((uploadId) => fetchUpload(uploadId)),
  );
  return snapshots.map(itemFromSnapshot);
}

export function batchRestorePhase(
  items: readonly UploadBatchItem[],
): "importing" | "completed" | "idle" {
  if (items.some((item) => item.status === "importing")) {
    return "importing";
  }
  if (items.some((item) => item.status === "completed" && item.datasetId)) {
    return "completed";
  }
  return "idle";
}

export function firstCompletedDatasetId(
  items: readonly UploadBatchItem[],
): string | null {
  return (
    items.find((item) => item.status === "completed" && item.datasetId)
      ?.datasetId ?? null
  );
}
