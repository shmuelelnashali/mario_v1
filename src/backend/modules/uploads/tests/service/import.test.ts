import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({
  after: (fn: () => void) => {
    fn();
  },
}));

vi.mock("../../service/shared", () => ({
  requireOwnedUpload: vi.fn(),
}));

vi.mock("../../repository", () => ({
  listLayers: vi.fn(),
  claimUploadForImport: vi.fn(),
  updateUpload: vi.fn(),
}));

vi.mock("../../service/import-job", () => ({
  resumeImportJobIfIdle: vi.fn(),
}));

vi.mock("@/core/http/rate-limit", () => ({
  assertRateLimit: vi.fn(),
}));

vi.mock("@/modules/runs/public", () => ({
  requireUploadCapability: vi.fn(),
  findIngestionRunByIdempotency: vi.fn(),
  createIngestionRun: vi.fn(),
}));

import { ConflictError, ValidationError } from "@/core/errors";
import { assertRateLimit } from "@/core/http/rate-limit";
import {
  createIngestionRun,
  findIngestionRunByIdempotency,
  requireUploadCapability,
} from "@/modules/runs/public";

import * as repo from "../../repository";
import { resumeImportJobIfIdle } from "../../service/import-job";
import { startImport } from "../../service/import";
import { requireOwnedUpload } from "../../service/shared";

const requireOwned = vi.mocked(requireOwnedUpload);
const listLayers = vi.mocked(repo.listLayers);
const claimUpload = vi.mocked(repo.claimUploadForImport);
const updateUpload = vi.mocked(repo.updateUpload);
const requireUpload = vi.mocked(requireUploadCapability);
const findByKey = vi.mocked(findIngestionRunByIdempotency);
const createRun = vi.mocked(createIngestionRun);
const resumeJob = vi.mocked(resumeImportJobIfIdle);
const rateLimit = vi.mocked(assertRateLimit);

const uploadRow = {
  id: "UPL-1",
  datasetId: "DST-1",
  catalogId: "CAT-1",
  status: "configured",
};

function requestWithKey(key: string): Request {
  return new Request("http://localhost/api/ingestion/uploads/UPL-1/import", {
    method: "POST",
    headers: { "Idempotency-Key": key },
  });
}

describe("startImport", () => {
  beforeEach(() => {
    requireOwned.mockReset();
    listLayers.mockReset();
    claimUpload.mockReset();
    updateUpload.mockReset();
    requireUpload.mockReset();
    findByKey.mockReset();
    createRun.mockReset();
    resumeJob.mockReset();
    rateLimit.mockReset();

    requireOwned.mockResolvedValue({
      user: {
        id: "USR-1",
        email: "a@example.com",
        displayName: "Ada",
        isSuperAdmin: false,
        tokenVersion: 0,
        disabledAt: null,
      },
      upload: uploadRow,
    } as never);
    listLayers.mockResolvedValue([
      { id: "LYR-1", selected: true, sourceLayerKey: "roads" },
    ] as never);
    requireUpload.mockResolvedValue(undefined as never);
    rateLimit.mockResolvedValue(undefined as never);
    findByKey.mockResolvedValue(null);
    updateUpload.mockResolvedValue(null);
  });

  it("claims the upload then creates a run and schedules the job", async () => {
    claimUpload.mockResolvedValue({
      ...uploadRow,
      status: "importing",
    } as never);
    createRun.mockResolvedValue({
      id: "RUN-1",
      dataset_id: "DST-1",
      subject_id: "UPL-1",
    } as never);

    await expect(
      startImport(requestWithKey("key-1"), "UPL-1"),
    ).resolves.toEqual({
      run_id: "RUN-1",
      dataset_id: "DST-1",
      upload_id: "UPL-1",
    });

    expect(claimUpload).toHaveBeenCalledWith("UPL-1");
    expect(createRun).toHaveBeenCalledOnce();
    expect(resumeJob).toHaveBeenCalledWith("RUN-1", "UPL-1");
  });

  it("returns the existing run without claiming when the idempotency key matches", async () => {
    findByKey.mockResolvedValue({
      id: "RUN-EXISTING",
      dataset_id: "DST-1",
      subject_id: "UPL-1",
    } as never);

    await expect(
      startImport(requestWithKey("key-1"), "UPL-1"),
    ).resolves.toEqual({
      run_id: "RUN-EXISTING",
      dataset_id: "DST-1",
      upload_id: "UPL-1",
    });

    expect(claimUpload).not.toHaveBeenCalled();
    expect(createRun).not.toHaveBeenCalled();
    expect(resumeJob).toHaveBeenCalledWith("RUN-EXISTING", "UPL-1");
  });

  it("rejects a second concurrent start when the claim fails", async () => {
    claimUpload.mockResolvedValue(null);

    await expect(
      startImport(requestWithKey("key-other"), "UPL-1"),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(createRun).not.toHaveBeenCalled();
    expect(resumeJob).not.toHaveBeenCalled();
  });

  it("returns the raced idempotent run when claim fails but the key already exists", async () => {
    claimUpload.mockResolvedValue(null);
    findByKey.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: "RUN-RACED",
      dataset_id: "DST-1",
      subject_id: "UPL-1",
    } as never);

    await expect(
      startImport(requestWithKey("key-1"), "UPL-1"),
    ).resolves.toEqual({
      run_id: "RUN-RACED",
      dataset_id: "DST-1",
      upload_id: "UPL-1",
    });

    expect(createRun).not.toHaveBeenCalled();
    expect(resumeJob).toHaveBeenCalledWith("RUN-RACED", "UPL-1");
  });

  it("reverts the claim when run creation fails", async () => {
    claimUpload.mockResolvedValue({
      ...uploadRow,
      status: "importing",
    } as never);
    createRun.mockRejectedValue(new Error("db down"));

    await expect(startImport(requestWithKey("key-1"), "UPL-1")).rejects.toThrow(
      "db down",
    );

    expect(updateUpload).toHaveBeenCalledWith("UPL-1", {
      status: "configured",
    });
    expect(resumeJob).not.toHaveBeenCalled();
  });

  it("requires an Idempotency-Key header", async () => {
    await expect(
      startImport(
        new Request("http://localhost/api/ingestion/uploads/UPL-1/import", {
          method: "POST",
        }),
        "UPL-1",
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(claimUpload).not.toHaveBeenCalled();
  });
});
