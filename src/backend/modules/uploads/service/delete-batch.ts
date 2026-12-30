import "server-only";

import { removeUploadTempDir } from "@/core/storage/temp";

import * as repo from "../repository";
import { requireDeletableUploadBatch } from "./batch-access";
import { purgeDataset } from "./delete-dataset";

export async function deleteUploadBatch(
  request: Request,
  batchId: string,
): Promise<{ ok: true }> {
  const { batch } = await requireDeletableUploadBatch(request, batchId);
  const uploads = await repo.listUploadsByBatchId(batch.id);
  const datasetIds = [
    ...new Set(
      uploads
        .map((upload) => upload.datasetId)
        .filter((datasetId): datasetId is string => Boolean(datasetId)),
    ),
  ];
  for (const datasetId of datasetIds) {
    await purgeDataset(datasetId);
  }
  const remaining = await repo.listUploadsByBatchId(batch.id);
  for (const upload of remaining) {
    await repo.deleteUploadById(upload.id);
    await removeUploadTempDir(upload.id);
  }
  await repo.deleteUploadBatchById(batch.id);
  return { ok: true };
}
