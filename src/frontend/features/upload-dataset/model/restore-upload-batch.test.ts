import { describe, expect, it, vi } from "vitest";

import type * as IngestionApi from "../api/ingestion";
import {
  batchRestorePhase,
  firstCompletedDatasetId,
  restoreUploadBatch,
} from "./restore-upload-batch";
import type { UploadBatchItem } from "./upload-batch";

const fetchUpload = vi.fn();

vi.mock("../api/ingestion", async (importOriginal) => {
  const actual = await importOriginal<typeof IngestionApi>();
  return {
    ...actual,
    fetchUpload: ((...args: Parameters<typeof actual.fetchUpload>) =>
      fetchUpload(...args) as ReturnType<
        typeof actual.fetchUpload
      >) as typeof actual.fetchUpload,
  };
});

function snapshot(
  uploadId: string,
  status: string,
  datasetId: string | null = null,
) {
  return {
    upload_id: uploadId,
    original_file_name: `${uploadId}.csv`,
    size_bytes: 12,
    detected_format: "csv",
    status,
    checksum_sha256: null,
    dataset_id: datasetId,
    catalog_id: null,
    layers: [],
    run_id: status === "importing" ? "RUN-1" : null,
    inspect_loaded: null,
    inspect_total: null,
  };
}

function item(
  overrides: Partial<UploadBatchItem> & Pick<UploadBatchItem, "status">,
): UploadBatchItem {
  return {
    id: "1",
    file: null,
    name: "a.csv",
    sizeBytes: 1,
    extensionLabel: "CSV",
    supported: true,
    selected: true,
    uploadId: "UPL-1",
    datasetId: null,
    runId: null,
    error: null,
    uploadProgress: null,
    inspectProgress: null,
    ...overrides,
  };
}

describe("restoreUploadBatch", () => {
  it("maps inspected uploads without restoring a selection step", async () => {
    fetchUpload.mockImplementation((uploadId: string) =>
      Promise.resolve(snapshot(uploadId, "inspected")),
    );

    const items = await restoreUploadBatch(["UPL-1", "UPL-2"]);

    expect(items.map((entry) => entry.uploadId)).toEqual(["UPL-1", "UPL-2"]);
    expect(items.every((entry) => entry.status === "inspected")).toBe(true);
    expect(batchRestorePhase(items)).toBe("idle");
  });

  it("prefers an in-flight import over a completed sibling", () => {
    const items = [
      item({ status: "completed", datasetId: "DST-1" }),
      item({ id: "2", status: "importing", runId: "RUN-2" }),
    ];
    expect(batchRestorePhase(items)).toBe("importing");
    expect(firstCompletedDatasetId(items)).toBe("DST-1");
  });
});
