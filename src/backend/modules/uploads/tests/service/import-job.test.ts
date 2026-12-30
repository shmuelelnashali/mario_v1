import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/core/observability/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

vi.mock("@/core/db/advisory-lock", () => ({
  withManageAdvisoryLock: vi.fn((_key: string, fn: () => Promise<unknown>) =>
    fn(),
  ),
}));

vi.mock("@/core/physical", () => ({
  dropStagingTables: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/core/storage/temp", () => ({
  removeUploadTempDir: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/modules/datasets/public", () => ({
  getDataset: vi.fn(),
}));

vi.mock("@/modules/runs/public", () => ({
  clearRunMeasurement: vi.fn(),
  completeRun: vi.fn(() => Promise.resolve()),
  failRun: vi.fn(() => Promise.resolve()),
  isCancelRequested: vi.fn(() => Promise.resolve(false)),
  markRunRunning: vi.fn(() => Promise.resolve()),
  setRunMeasurement: vi.fn(),
  updateRunProgress: vi.fn(() => Promise.resolve()),
}));

vi.mock("../../repository", () => ({
  findUploadById: vi.fn(),
  listLayers: vi.fn(),
  updateUpload: vi.fn(() => Promise.resolve(null)),
}));

vi.mock("../../service/import-layer", () => ({
  importSelectedLayer: vi.fn(() => Promise.resolve()),
}));

import { dropStagingTables } from "@/core/physical";
import { removeUploadTempDir } from "@/core/storage/temp";
import { getDataset } from "@/modules/datasets/public";
import {
  completeRun,
  failRun,
  isCancelRequested,
  markRunRunning,
  updateRunProgress,
} from "@/modules/runs/public";

import * as repo from "../../repository";
import { resumeImportJobIfIdle } from "../../service/import-job";
import { importSelectedLayer } from "../../service/import-layer";

const findUpload = vi.mocked(repo.findUploadById);
const listLayers = vi.mocked(repo.listLayers);
const updateUpload = vi.mocked(repo.updateUpload);
const dataset = vi.mocked(getDataset);
const importLayer = vi.mocked(importSelectedLayer);
const markRunning = vi.mocked(markRunRunning);
const complete = vi.mocked(completeRun);
const fail = vi.mocked(failRun);
const cancelRequested = vi.mocked(isCancelRequested);
const progress = vi.mocked(updateRunProgress);
const dropTables = vi.mocked(dropStagingTables);
const removeTemp = vi.mocked(removeUploadTempDir);

function csvUpload() {
  return {
    id: "UPL-CSV",
    originalFileName: "cities.csv",
    sizeBytes: 24,
    checksumSha256: null,
    tempPath: "/tmp/UPL-CSV/cities.csv",
    detectedFormat: "csv" as const,
    status: "importing",
    datasetId: "DST-1",
    catalogId: "CAT-1",
    uploadedBy: "USR-1",
    batchId: "BAT-1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };
}

function selectedLayer() {
  return {
    id: "LYR-1",
    uploadId: "UPL-CSV",
    sourceLayerKey: "default",
    displayName: "CSV",
    selected: true,
    columnConfig: [
      {
        source_name: "name",
        physical_name: "name",
        pg_type: "text" as const,
        nullable: true,
        sample_values: ["Tel Aviv"],
      },
    ],
    rawPhysicalId: null,
    enrichmentPhysicalId: null,
    importedRows: null,
    skippedRows: null,
    failedRows: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };
}

async function waitUntil(predicate: () => boolean, label: string) {
  const deadline = Date.now() + 2_000;
  while (Date.now() < deadline) {
    if (predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

describe("resumeImportJobIfIdle (CSV)", () => {
  beforeEach(() => {
    findUpload.mockReset();
    listLayers.mockReset();
    updateUpload.mockReset();
    dataset.mockReset();
    importLayer.mockReset();
    markRunning.mockReset();
    complete.mockReset();
    fail.mockReset();
    cancelRequested.mockReset();
    progress.mockReset();
    dropTables.mockReset();
    removeTemp.mockReset();

    findUpload.mockResolvedValue(csvUpload());
    dataset.mockResolvedValue({
      id: "DST-1",
      catalog_id: "CAT-1",
      name: "cities",
      raw_columns: [],
      work_columns: [{ name: "notes" }],
      created_by: "USR-1",
      created_at: "2026-01-01T00:00:00.000Z",
    });
    listLayers.mockResolvedValue([selectedLayer()]);
    importLayer.mockResolvedValue(undefined);
    markRunning.mockResolvedValue(undefined);
    complete.mockResolvedValue(undefined);
    fail.mockResolvedValue(undefined);
    cancelRequested.mockResolvedValue(false);
    progress.mockResolvedValue(undefined);
    dropTables.mockResolvedValue(undefined);
    removeTemp.mockResolvedValue(undefined);
    updateUpload.mockResolvedValue(null);
  });

  it("imports the CSV layer then completes the run and cleans temp files", async () => {
    const runId = `RUN-CSV-OK-${Date.now()}`;
    resumeImportJobIfIdle(runId, "UPL-CSV");

    await waitUntil(() => complete.mock.calls.length > 0, "completeRun");

    expect(markRunning).toHaveBeenCalledWith(runId);
    expect(importLayer).toHaveBeenCalledWith(
      expect.objectContaining({
        uploadId: "UPL-CSV",
        datasetId: "DST-1",
        detectedFormat: "csv",
        tempPath: "/tmp/UPL-CSV/cities.csv",
        layer: expect.objectContaining({ sourceLayerKey: "default" }),
      }),
    );
    expect(removeTemp).toHaveBeenCalledWith("UPL-CSV");
    expect(updateUpload).toHaveBeenCalledWith("UPL-CSV", {
      status: "completed",
    });
    expect(complete).toHaveBeenCalledWith(runId);
    expect(fail).not.toHaveBeenCalled();
  });

  it("does not import again when the upload is already completed", async () => {
    const runId = `RUN-CSV-DONE-${Date.now()}`;
    findUpload.mockResolvedValue({ ...csvUpload(), status: "completed" });

    resumeImportJobIfIdle(runId, "UPL-CSV");

    await waitUntil(
      () => findUpload.mock.calls.length > 0,
      "findUpload completed",
    );
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(importLayer).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
    expect(fail).not.toHaveBeenCalled();
  });

  it("skips a layer that already has staging tables", async () => {
    const runId = `RUN-CSV-SKIP-${Date.now()}`;
    listLayers.mockResolvedValue([
      {
        ...selectedLayer(),
        rawPhysicalId: "PHY-RAW",
        enrichmentPhysicalId: "PHY-ENR",
      },
    ]);

    resumeImportJobIfIdle(runId, "UPL-CSV");

    await waitUntil(() => complete.mock.calls.length > 0, "complete skipped");

    expect(importLayer).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalledWith(runId);
  });

  it("marks the upload failed and drops staging when the CSV layer import throws", async () => {
    const runId = `RUN-CSV-FAIL-${Date.now()}`;
    importLayer.mockImplementation((input) => {
      input.createdPhysical.push("stg_raw_csv", "stg_enr_csv");
      return Promise.reject(new Error("COPY failed"));
    });

    resumeImportJobIfIdle(runId, "UPL-CSV");

    await waitUntil(() => fail.mock.calls.length > 0, "failRun");

    expect(dropTables).toHaveBeenCalledWith(["stg_raw_csv", "stg_enr_csv"]);
    expect(updateUpload).toHaveBeenCalledWith("UPL-CSV", { status: "failed" });
    expect(fail).toHaveBeenCalledWith(runId, "COPY failed");
    expect(complete).not.toHaveBeenCalled();
  });

  it("stops on cancel without completing the CSV import", async () => {
    const runId = `RUN-CSV-CANCEL-${Date.now()}`;
    cancelRequested.mockResolvedValue(true);

    resumeImportJobIfIdle(runId, "UPL-CSV");

    await waitUntil(() => fail.mock.calls.length > 0, "failRun cancel");

    expect(importLayer).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledWith(runId, "Cancelled");
    expect(complete).not.toHaveBeenCalled();
  });
});
