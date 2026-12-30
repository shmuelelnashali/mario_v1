import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../service/batch-access", () => ({
  requireVisibleUploadBatch: vi.fn(),
}));

vi.mock("../../repository", () => ({
  findUploadBatchListRow: vi.fn(),
  listUploadsByBatchId: vi.fn(),
}));

vi.mock("../../service/approval-counts", () => ({
  approvalCountsForDatasets: vi.fn(),
}));

import * as repo from "../../repository";
import { approvalCountsForDatasets } from "../../service/approval-counts";
import { requireVisibleUploadBatch } from "../../service/batch-access";
import { getUploadBatch } from "../../service/get-batch";

const requireVisible = vi.mocked(requireVisibleUploadBatch);
const findRow = vi.mocked(repo.findUploadBatchListRow);
const listFiles = vi.mocked(repo.listUploadsByBatchId);
const approvalCounts = vi.mocked(approvalCountsForDatasets);

const listRow = {
  id: "BAT-1",
  name: "roads.csv",
  uploadedBy: "USR-1",
  catalogId: "CAT-1",
  fileCount: 1,
  createdAt: new Date("2026-01-15T10:00:00.000Z"),
  uploaderDisplayName: "Ada",
  catalogName: "Roads",
};

describe("getUploadBatch", () => {
  beforeEach(() => {
    requireVisible.mockReset();
    findRow.mockReset();
    listFiles.mockReset();
    approvalCounts.mockReset();
    requireVisible.mockResolvedValue({} as never);
    findRow.mockResolvedValue(listRow);
  });

  it("hides approval counts when no work table exists", async () => {
    listFiles.mockResolvedValue([
      {
        id: "UPL-1",
        originalFileName: "roads.csv",
        sizeBytes: 10,
        checksumSha256: null,
        tempPath: "/tmp/roads.csv",
        detectedFormat: "csv",
        status: "configured",
        datasetId: "DST-1",
        catalogId: "CAT-1",
        uploadedBy: "USR-1",
        batchId: "BAT-1",
        createdAt: new Date("2026-01-15T10:00:00.000Z"),
        updatedAt: new Date("2026-01-15T10:00:00.000Z"),
      },
    ]);
    approvalCounts.mockResolvedValue({
      approved_count: null,
      in_progress_count: null,
    });

    const detail = await getUploadBatch(
      new Request("http://localhost/api/ingestion/upload-batches/BAT-1"),
      "BAT-1",
    );

    expect(detail.approved_count).toBeNull();
    expect(detail.in_progress_count).toBeNull();
    expect(detail.files).toHaveLength(1);
  });

  it("returns approval counts from the work tables", async () => {
    listFiles.mockResolvedValue([
      {
        id: "UPL-1",
        originalFileName: "roads.csv",
        sizeBytes: 10,
        checksumSha256: null,
        tempPath: "/tmp/roads.csv",
        detectedFormat: "csv",
        status: "completed",
        datasetId: "DST-1",
        catalogId: "CAT-1",
        uploadedBy: "USR-1",
        batchId: "BAT-1",
        createdAt: new Date("2026-01-15T10:00:00.000Z"),
        updatedAt: new Date("2026-01-15T10:00:00.000Z"),
      },
    ]);
    approvalCounts.mockResolvedValue({
      approved_count: 4,
      in_progress_count: 6,
    });

    const detail = await getUploadBatch(
      new Request("http://localhost/api/ingestion/upload-batches/BAT-1"),
      "BAT-1",
    );

    expect(approvalCounts).toHaveBeenCalledWith(["DST-1"]);
    expect(detail.approved_count).toBe(4);
    expect(detail.in_progress_count).toBe(6);
  });
});
