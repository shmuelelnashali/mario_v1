import "server-only";

import { withManageUow } from "@/core/db/uow";
import { dropStagingTables, listStagingTables } from "@/core/physical";
import { removeUploadTempDir } from "@/core/storage/temp";
import {
  deleteDatasetAreas,
  deleteDatasetMapViews,
  deleteDatasetSelections,
  deleteDatasetRow,
  requireDatasetAccess,
} from "@/modules/datasets/public";
import { closeDatasetCommits } from "@/modules/publishing/public";
import { deleteRunsForDataset } from "@/modules/runs/public";
import { deleteDatasetColumnMappings } from "@/modules/rules/public";

import * as repo from "../repository";

export async function purgeDataset(datasetId: string): Promise<void> {
  const [tables, uploadIds] = await Promise.all([
    listStagingTables(datasetId),
    repo.listUploadIdsByDataset(datasetId),
  ]);

  await withManageUow(async (tx) => {
    await closeDatasetCommits(datasetId, tx);
    await deleteRunsForDataset(datasetId, tx);
    await repo.deleteUploadsByDataset(datasetId, tx);
    await deleteDatasetRow(datasetId, tx);
  });

  await Promise.all([
    dropStagingTables(tables),
    deleteDatasetAreas(datasetId),
    deleteDatasetMapViews(datasetId),
    deleteDatasetSelections(datasetId),
    deleteDatasetColumnMappings(datasetId),
  ]);
  await Promise.all(uploadIds.map((uploadId) => removeUploadTempDir(uploadId)));
}

export async function deleteDataset(
  request: Request,
  datasetId: string,
): Promise<{ ok: true }> {
  await requireDatasetAccess(request, datasetId, "upload");
  await purgeDataset(datasetId);
  return { ok: true };
}
