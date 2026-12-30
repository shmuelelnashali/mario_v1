import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../service/shared", () => ({
  requireOwnedUpload: vi.fn(),
  uploadWorkDir: (tempPath: string) => `${tempPath}-work`,
}));

vi.mock("@/core/http/rate-limit", () => ({
  assertRateLimit: vi.fn(),
}));

vi.mock("@/core/ids", () => ({
  createSystemId: () => "LYR-1",
}));

vi.mock("../../service/parsers", () => ({
  inspectUploadFile: vi.fn(),
  parseLayerSample: vi.fn(),
}));

vi.mock("../../repository", () => ({
  updateUpload: vi.fn(),
  replaceLayers: vi.fn(),
  findUploadById: vi.fn(),
}));

vi.mock("../../service/upload-measurement", () => ({
  setUploadMeasurement: vi.fn(),
  clearUploadMeasurement: vi.fn(),
}));

import { assertRateLimit } from "@/core/http/rate-limit";

import { inspectUploadFile } from "../../service/parsers";
import * as repo from "../../repository";
import { inspectUpload } from "../../service/inspect";
import { requireOwnedUpload } from "../../service/shared";
import {
  clearUploadMeasurement,
  setUploadMeasurement,
} from "../../service/upload-measurement";

const requireOwned = vi.mocked(requireOwnedUpload);
const rateLimit = vi.mocked(assertRateLimit);
const inspectFile = vi.mocked(inspectUploadFile);
const updateUpload = vi.mocked(repo.updateUpload);
const replaceLayers = vi.mocked(repo.replaceLayers);
const setMeasurement = vi.mocked(setUploadMeasurement);
const clearMeasurement = vi.mocked(clearUploadMeasurement);

describe("inspectUpload (CSV)", () => {
  beforeEach(() => {
    requireOwned.mockReset();
    rateLimit.mockReset();
    inspectFile.mockReset();
    updateUpload.mockReset();
    replaceLayers.mockReset();
    setMeasurement.mockReset();
    clearMeasurement.mockReset();

    requireOwned.mockResolvedValue({
      user: {
        id: "USR-1",
        email: "a@example.com",
        displayName: "Ada",
        isSuperAdmin: false,
        tokenVersion: 0,
        disabledAt: null,
      },
      upload: {
        id: "UPL-1",
        originalFileName: "cities.csv",
        sizeBytes: 24,
        checksumSha256: null,
        tempPath: "/tmp/UPL-1/cities.csv",
        detectedFormat: null,
        status: "uploaded",
        datasetId: null,
        catalogId: null,
        uploadedBy: "USR-1",
        batchId: "BAT-1",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    rateLimit.mockResolvedValue(undefined as never);
    inspectFile.mockResolvedValue({
      format: "csv",
      layers: [
        {
          key: "default",
          display_name: "CSV",
          row_count_estimate: null,
        },
      ],
      notes: [],
    });
    updateUpload.mockResolvedValue(null);
    replaceLayers.mockResolvedValue([]);
  });

  it("detects CSV, marks inspected, and stores the default layer", async () => {
    const request = new Request(
      "http://localhost/api/ingestion/uploads/UPL-1/inspect",
      { method: "POST" },
    );

    await expect(inspectUpload(request, "UPL-1")).resolves.toEqual({
      upload_id: "UPL-1",
      format: "csv",
      layers: [
        {
          key: "default",
          display_name: "CSV",
          row_count_estimate: null,
        },
      ],
      notes: [],
    });

    expect(inspectFile).toHaveBeenCalledWith(
      expect.objectContaining({
        filePath: "/tmp/UPL-1/cities.csv",
        fileName: "cities.csv",
        workDir: "/tmp/UPL-1/cities.csv-work",
      }),
    );
    expect(updateUpload).toHaveBeenCalledWith("UPL-1", {
      detectedFormat: "csv",
      status: "inspected",
    });
    expect(replaceLayers).toHaveBeenCalledWith("UPL-1", [
      {
        id: "LYR-1",
        sourceLayerKey: "default",
        displayName: "CSV",
        selected: true,
      },
    ]);
    expect(setMeasurement).toHaveBeenCalledWith("UPL-1", {
      loaded: 0,
      total: 24,
    });
    expect(setMeasurement).toHaveBeenCalledWith("UPL-1", {
      loaded: 24,
      total: 24,
    });
    expect(clearMeasurement).toHaveBeenCalledWith("UPL-1");
  });

  it("clears measurement when CSV inspect fails", async () => {
    inspectFile.mockRejectedValue(new Error("CSV parse failed"));

    await expect(
      inspectUpload(
        new Request("http://localhost/api/ingestion/uploads/UPL-1/inspect", {
          method: "POST",
        }),
        "UPL-1",
      ),
    ).rejects.toThrow("CSV parse failed");

    expect(clearMeasurement).toHaveBeenCalledWith("UPL-1");
    expect(updateUpload).not.toHaveBeenCalled();
  });
});
