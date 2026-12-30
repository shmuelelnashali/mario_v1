import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/identity/public", () => ({
  requireUserFromRequest: vi.fn(() =>
    Promise.resolve({ id: "user-1", isSuperAdmin: false }),
  ),
}));

vi.mock("../../repository", () => ({
  insertUploadBatch: vi.fn(),
  findUploadBatchById: vi.fn(),
  incrementUploadBatchFileCount: vi.fn(),
  updateUploadBatch: vi.fn(),
  listUploadsByBatchId: vi.fn(),
  deleteUploadBatchById: vi.fn(),
}));

import * as repo from "../../repository";
import { attachUploadToBatch, createUploadBatch } from "../../service/batches";

const insertUploadBatch = vi.mocked(repo.insertUploadBatch);
const findUploadBatchById = vi.mocked(repo.findUploadBatchById);
const incrementUploadBatchFileCount = vi.mocked(
  repo.incrementUploadBatchFileCount,
);
const updateUploadBatch = vi.mocked(repo.updateUploadBatch);

const batchRow = {
  id: "BAT-1",
  name: "Upload",
  uploadedBy: "user-1",
  catalogId: null,
  fileCount: 0,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

describe("upload batches", () => {
  beforeEach(() => {
    insertUploadBatch.mockReset();
    findUploadBatchById.mockReset();
    incrementUploadBatchFileCount.mockReset();
    updateUploadBatch.mockReset();
  });

  it("creates a batch for the signed-in user", async () => {
    insertUploadBatch.mockResolvedValue(batchRow);
    const created = await createUploadBatch(
      new Request("http://localhost/api/ingestion/upload-batches"),
      { name: "roads.csv" },
    );
    expect(created.batch_id).toBe("BAT-1");
    expect(insertUploadBatch).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "roads.csv",
        uploadedBy: "user-1",
        fileCount: 0,
      }),
    );
  });

  it("attaches a file and keeps the first file name", async () => {
    findUploadBatchById.mockResolvedValue(batchRow);
    incrementUploadBatchFileCount.mockResolvedValue({
      ...batchRow,
      fileCount: 1,
    });
    updateUploadBatch.mockResolvedValue({
      ...batchRow,
      name: "roads.csv",
      fileCount: 1,
    });

    await attachUploadToBatch({
      batchId: "BAT-1",
      uploadedBy: "user-1",
      fileName: "roads.csv",
    });

    expect(updateUploadBatch).toHaveBeenCalledWith("BAT-1", {
      name: "roads.csv",
      catalogId: null,
    });
  });
});
