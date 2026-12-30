import "server-only";

import { NotFoundError } from "@/core/errors";

import * as repo from "../repository";
import type { UploadBatchDetail } from "../schemas";
import { approvalCountsForDatasets } from "./approval-counts";
import { requireVisibleUploadBatch } from "./batch-access";
import { uploadBatchName } from "./batch-name";
import { uploadBatchStatus } from "./batch-status";

export async function getUploadBatch(
  request: Request,
  batchId: string,
): Promise<UploadBatchDetail> {
  await requireVisibleUploadBatch(request, batchId);
  const row = await repo.findUploadBatchListRow(batchId);
  if (!row) {
    throw new NotFoundError("Upload batch not found");
  }
  const files = await repo.listUploadsByBatchId(row.id);
  const datasetIds = [
    ...new Set(
      files
        .map((file) => file.datasetId)
        .filter((datasetId): datasetId is string => Boolean(datasetId)),
    ),
  ];
  const counts = await approvalCountsForDatasets(datasetIds);
  return {
    batch_id: row.id,
    name: uploadBatchName(row.name, row.fileCount),
    uploaded_by: row.uploadedBy,
    uploader_display_name: row.uploaderDisplayName,
    created_at: row.createdAt.toISOString(),
    catalog_id: row.catalogId,
    catalog_name: row.catalogName,
    file_count: row.fileCount,
    file_names: files.map((file) => file.originalFileName),
    status: uploadBatchStatus(files.map((file) => file.status)),
    dataset_ids: datasetIds,
    approved_count: counts.approved_count,
    in_progress_count: counts.in_progress_count,
    files: files.map((file) => ({
      upload_id: file.id,
      original_file_name: file.originalFileName,
      status: file.status,
      dataset_id: file.datasetId,
    })),
  };
}
