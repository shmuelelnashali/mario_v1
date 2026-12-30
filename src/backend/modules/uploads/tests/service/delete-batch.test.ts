import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../service/batch-access", () => ({
  requireDeletableUploadBatch: vi.fn(),
}));

vi.mock("../../repository", () => ({
  listUploadsByBatchId: vi.fn(),
  deleteUploadById: vi.fn(),
  deleteUploadBatchById: vi.fn(),
}));

vi.mock("../../service/delete-dataset", () => ({
  purgeDataset: vi.fn(),
}));

vi.mock("@/core/storage/temp", () => ({
  removeUploadTempDir: vi.fn(),
}));

import { removeUploadTempDir } from "@/core/storage/temp";

import * as repo from "../../repository";
import { requireDeletableUploadBatch } from "../../service/batch-access";
import { deleteUploadBatch } from "../../service/delete-batch";
import { purgeDataset } from "../../service/delete-dataset";

const requireDeletable = vi.mocked(requireDeletableUploadBatch);
const listFiles = vi.mocked(repo.listUploadsByBatchId);
const deleteUpload = vi.mocked(repo.deleteUploadById);
const deleteBatch = vi.mocked(repo.deleteUploadBatchById);
const purge = vi.mocked(purgeDataset);
const removeTemp = vi.mocked(removeUploadTempDir);

describe("deleteUploadBatch", () => {
  beforeEach(() => {
    requireDeletable.mockReset();
    listFiles.mockReset();
    deleteUpload.mockReset();
    deleteBatch.mockReset();
    purge.mockReset();
    removeTemp.mockReset();
    requireDeletable.mockResolvedValue({
      batch: { id: "BAT-1" },
    } as never);
    deleteUpload.mockResolvedValue(true);
    deleteBatch.mockResolvedValue(true);
    purge.mockResolvedValue(undefined);
    removeTemp.mockResolvedValue(undefined);
  });

  it("deletes every Dataset and leftover file in the batch", async () => {
    listFiles
      .mockResolvedValueOnce([
        {
          id: "UPL-1",
          datasetId: "DST-1",
        },
        {
          id: "UPL-2",
          datasetId: null,
        },
      ] as never)
      .mockResolvedValueOnce([
        {
          id: "UPL-2",
          datasetId: null,
        },
      ] as never);

    await expect(
      deleteUploadBatch(
        new Request("http://localhost/api/ingestion/upload-batches/BAT-1", {
          method: "DELETE",
        }),
        "BAT-1",
      ),
    ).resolves.toEqual({ ok: true });

    expect(purge).toHaveBeenCalledWith("DST-1");
    expect(deleteUpload).toHaveBeenCalledWith("UPL-2");
    expect(removeTemp).toHaveBeenCalledWith("UPL-2");
    expect(deleteBatch).toHaveBeenCalledWith("BAT-1");
  });
});
