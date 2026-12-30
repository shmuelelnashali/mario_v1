import "server-only";

import { withManageAdvisoryLock } from "@/core/db/advisory-lock";
import { logger } from "@/core/observability/logger";
import { dropStagingTables } from "@/core/physical";
import { removeUploadTempDir } from "@/core/storage/temp";
import { getDataset, type DatasetDto } from "@/modules/datasets/public";
import {
  clearRunMeasurement,
  completeRun,
  failRun,
  isCancelRequested,
  markRunRunning,
  setRunMeasurement,
  updateRunProgress,
} from "@/modules/runs/public";

import * as repo from "../repository";
import { importSelectedLayer } from "./import-layer";

type DetectedFormat = "csv" | "json" | "xlsx" | "shp" | "gdb";

type ReadyUpload = {
  datasetId: string;
  workColumns: DatasetDto["work_columns"];
  tempPath: string;
  format: DetectedFormat;
};

async function loadReadyUpload(
  runId: string,
  uploadId: string,
): Promise<ReadyUpload | null> {
  const upload = await repo.findUploadById(uploadId);
  if (!upload?.datasetId || !upload.catalogId) {
    await failRun(runId, "Upload is not associated to a Dataset");
    return null;
  }
  const dataset = await getDataset(upload.datasetId);
  if (!dataset) {
    await failRun(runId, "Upload is not associated to a Dataset");
    return null;
  }
  if (!upload.detectedFormat) {
    await failRun(runId, "Upload format unknown");
    return null;
  }
  return {
    datasetId: upload.datasetId,
    workColumns: dataset.work_columns,
    tempPath: upload.tempPath,
    format: upload.detectedFormat as DetectedFormat,
  };
}

async function importAllLayers(input: {
  runId: string;
  uploadId: string;
  ready: ReadyUpload;
  createdPhysical: string[];
}): Promise<"cancelled" | "done"> {
  const layers = (await repo.listLayers(input.uploadId)).filter(
    (layer) => layer.selected,
  );
  if (layers.length === 0) {
    throw new Error("No selected layers to import");
  }

  let step = 0;
  for (const layer of layers) {
    if (await isCancelRequested(input.runId)) {
      await failRun(input.runId, "Cancelled");
      await dropStagingTables(input.createdPhysical);
      return "cancelled";
    }
    step += 1;
    if (layer.rawPhysicalId && layer.enrichmentPhysicalId) {
      continue;
    }
    const baseProgress = Math.min(
      90,
      Math.round(((step - 1) / layers.length) * 80) + 5,
    );
    await importSelectedLayer({
      uploadId: input.uploadId,
      datasetId: input.ready.datasetId,
      detectedFormat: input.ready.format,
      tempPath: input.ready.tempPath,
      layer,
      workColumns: input.ready.workColumns,
      createdPhysical: input.createdPhysical,
      onStage: async (stage) => {
        await publishStage(input.runId, Math.min(90, baseProgress + 5), stage);
      },
      onMeasure: (measurement) => {
        setRunMeasurement(input.runId, measurement);
      },
    });
    await publishStage(
      input.runId,
      Math.min(90, Math.round((step / layers.length) * 80)),
      `layer_done:${layer.sourceLayerKey}`,
    );
  }
  return "done";
}

const activeImportJobs = new Set<string>();

export function resumeImportJobIfIdle(runId: string, uploadId: string): void {
  if (activeImportJobs.has(runId)) {
    return;
  }
  activeImportJobs.add(runId);
  void executeImportJob({ runId, uploadId }).finally(() => {
    activeImportJobs.delete(runId);
  });
}

async function executeImportJob(input: {
  runId: string;
  uploadId: string;
}): Promise<void> {
  await withManageAdvisoryLock(`ingestion_import:${input.runId}`, async () => {
    await executeImportJobLocked(input);
  });
}

async function executeImportJobLocked(input: {
  runId: string;
  uploadId: string;
}): Promise<void> {
  const upload = await repo.findUploadById(input.uploadId);
  if (upload?.status === "completed") {
    return;
  }
  const ready = await loadReadyUpload(input.runId, input.uploadId);
  if (!ready) {
    return;
  }

  await markRunRunning(input.runId);
  await publishStage(input.runId, 2, "starting");

  const createdPhysical: string[] = [];
  try {
    const result = await importAllLayers({
      runId: input.runId,
      uploadId: input.uploadId,
      ready,
      createdPhysical,
    });
    if (result === "cancelled") {
      return;
    }
    await publishStage(input.runId, 95, "cleanup");
    await removeUploadTempDir(input.uploadId);
    await repo.updateUpload(input.uploadId, { status: "completed" });
    await completeRun(input.runId);
  } catch (error) {
    logger.error(
      { err: error, run_id: input.runId, upload_id: input.uploadId },
      "ingestion import failed",
    );
    await dropStagingTables(createdPhysical).catch(() => undefined);
    await repo.updateUpload(input.uploadId, { status: "failed" });
    await failRun(
      input.runId,
      error instanceof Error ? error.message : "Import failed",
    );
  } finally {
    clearRunMeasurement(input.runId);
  }
}

async function publishStage(
  runId: string,
  progress: number,
  stage: string,
): Promise<void> {
  await updateRunProgress({ runId, progress, stage });
}
