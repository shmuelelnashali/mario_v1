import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../service/shared", () => ({
  requireOwnedUpload: vi.fn(),
  toUploadResponse: vi.fn(),
}));

vi.mock("../../service/inspect", () => ({
  suggestColumns: vi.fn(),
}));

vi.mock("../../repository", () => ({
  listLayers: vi.fn(),
  updateLayerSelection: vi.fn(),
  updateLayerColumns: vi.fn(),
  updateUpload: vi.fn(),
  findUploadBatchById: vi.fn(),
  updateUploadBatch: vi.fn(),
}));

vi.mock("@/modules/datasets/public", () => ({
  createDataset: vi.fn(),
  snapshotColumnNames: vi.fn(() => ["name"]),
}));

vi.mock("@/modules/catalog/public", () => ({
  getCatalogById: vi.fn(),
}));

vi.mock("@/modules/standards/public", () => ({
  loadStandardSnapshot: vi.fn(),
}));

vi.mock("@/modules/runs/public", () => ({
  requireUploadCapability: vi.fn(),
}));

import { createDataset } from "@/modules/datasets/public";
import { getCatalogById } from "@/modules/catalog/public";
import { requireUploadCapability } from "@/modules/runs/public";
import { loadStandardSnapshot } from "@/modules/standards/public";

import * as repo from "../../repository";
import { associateUpload } from "../../service/associate";
import { suggestColumns } from "../../service/inspect";
import { requireOwnedUpload, toUploadResponse } from "../../service/shared";

const requireOwned = vi.mocked(requireOwnedUpload);
const toResponse = vi.mocked(toUploadResponse);
const suggest = vi.mocked(suggestColumns);
const listLayers = vi.mocked(repo.listLayers);
const updateLayerSelection = vi.mocked(repo.updateLayerSelection);
const updateLayerColumns = vi.mocked(repo.updateLayerColumns);
const updateUpload = vi.mocked(repo.updateUpload);
const create = vi.mocked(createDataset);
const findCatalog = vi.mocked(getCatalogById);
const loadSnapshot = vi.mocked(loadStandardSnapshot);
const requireUpload = vi.mocked(requireUploadCapability);

const suggestedColumn = {
  source_name: "name",
  physical_name: "name",
  pg_type: "text" as const,
  nullable: true,
  sample_values: ["a"],
};

describe("associateUpload", () => {
  beforeEach(() => {
    requireOwned.mockReset();
    toResponse.mockReset();
    suggest.mockReset();
    listLayers.mockReset();
    updateLayerSelection.mockReset();
    updateLayerColumns.mockReset();
    updateUpload.mockReset();
    create.mockReset();
    findCatalog.mockReset();
    loadSnapshot.mockReset();
    requireUpload.mockReset();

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
        originalFileName: "places.gdb.zip",
        sizeBytes: 10,
        checksumSha256: null,
        tempPath: "/tmp/UPL-1/places.gdb.zip",
        detectedFormat: "gdb",
        status: "inspected",
        datasetId: null,
        catalogId: null,
        uploadedBy: "USR-1",
        batchId: "BAT-1",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    vi.mocked(repo.findUploadBatchById).mockResolvedValue({
      id: "BAT-1",
      name: "places.gdb.zip",
      uploadedBy: "USR-1",
      catalogId: null,
      fileCount: 1,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    vi.mocked(repo.updateUploadBatch).mockResolvedValue({
      id: "BAT-1",
      name: "places.gdb.zip",
      uploadedBy: "USR-1",
      catalogId: "CAT-1",
      fileCount: 1,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    findCatalog.mockResolvedValue({
      id: "CAT-1",
      is_active: true,
    } as Awaited<ReturnType<typeof getCatalogById>>);
    loadSnapshot.mockResolvedValue({
      fields: [{ physical_name: "name", is_id: false }],
    } as Awaited<ReturnType<typeof loadStandardSnapshot>>);
    suggest.mockImplementation((_request, _uploadId, layerKey) =>
      Promise.resolve({
        layer_key: layerKey,
        columns: [suggestedColumn],
      }),
    );
    create.mockResolvedValue({
      id: "DST-1",
      catalog_id: "CAT-1",
      name: "places",
      raw_columns: [],
      work_columns: [{ name: "name" }],
      created_by: "USR-1",
      created_at: "2026-01-01T00:00:00.000Z",
    });
    updateUpload.mockResolvedValue({
      id: "UPL-1",
      originalFileName: "places.gdb.zip",
      sizeBytes: 10,
      checksumSha256: null,
      tempPath: "/tmp/UPL-1/places.gdb.zip",
      detectedFormat: "gdb",
      status: "configured",
      datasetId: "DST-1",
      catalogId: "CAT-1",
      uploadedBy: "USR-1",
      batchId: "BAT-1",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    toResponse.mockReturnValue({
      upload_id: "UPL-1",
      original_file_name: "places.gdb.zip",
      size_bytes: 10,
      detected_format: "gdb",
      status: "configured",
      checksum_sha256: null,
      dataset_id: "DST-1",
      catalog_id: "CAT-1",
      layers: [],
      run_id: null,
      inspect_loaded: null,
      inspect_total: null,
    });
  });

  it("selects every discovered layer before creating the dataset", async () => {
    listLayers.mockResolvedValue([
      {
        id: "LYR-1",
        uploadId: "UPL-1",
        sourceLayerKey: "cities",
        displayName: "Cities",
        selected: false,
        columnConfig: null,
        rawPhysicalId: null,
        enrichmentPhysicalId: null,
        importedRows: null,
        skippedRows: null,
        failedRows: null,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
      {
        id: "LYR-2",
        uploadId: "UPL-1",
        sourceLayerKey: "roads",
        displayName: "Roads",
        selected: false,
        columnConfig: null,
        rawPhysicalId: null,
        enrichmentPhysicalId: null,
        importedRows: null,
        skippedRows: null,
        failedRows: null,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ]);

    const request = new Request(
      "http://localhost/api/ingestion/uploads/UPL-1/association",
      { method: "PUT" },
    );
    const result = await associateUpload(request, "UPL-1", {
      catalog_id: "CAT-1",
    });

    expect(updateLayerSelection).toHaveBeenCalledWith("UPL-1", [
      "cities",
      "roads",
    ]);
    expect(suggest).toHaveBeenCalledTimes(2);
    expect(updateLayerColumns).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        catalogId: "CAT-1",
        createdBy: "USR-1",
      }),
    );
    expect(result.dataset_id).toBe("DST-1");
    expect(result.catalog_id).toBe("CAT-1");
  });

  it("configures a CSV upload without re-suggesting existing columns", async () => {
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
        id: "UPL-CSV",
        originalFileName: "cities.csv",
        sizeBytes: 24,
        checksumSha256: null,
        tempPath: "/tmp/UPL-CSV/cities.csv",
        detectedFormat: "csv",
        status: "inspected",
        datasetId: null,
        catalogId: null,
        uploadedBy: "USR-1",
        batchId: "BAT-1",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    listLayers.mockResolvedValue([
      {
        id: "LYR-CSV",
        uploadId: "UPL-CSV",
        sourceLayerKey: "default",
        displayName: "CSV",
        selected: true,
        columnConfig: [suggestedColumn],
        rawPhysicalId: null,
        enrichmentPhysicalId: null,
        importedRows: null,
        skippedRows: null,
        failedRows: null,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ]);
    updateUpload.mockResolvedValue({
      id: "UPL-CSV",
      originalFileName: "cities.csv",
      sizeBytes: 24,
      checksumSha256: null,
      tempPath: "/tmp/UPL-CSV/cities.csv",
      detectedFormat: "csv",
      status: "configured",
      datasetId: "DST-1",
      catalogId: "CAT-1",
      uploadedBy: "USR-1",
      batchId: "BAT-1",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const result = await associateUpload(
      new Request(
        "http://localhost/api/ingestion/uploads/UPL-CSV/association",
        {
          method: "PUT",
        },
      ),
      "UPL-CSV",
      { catalog_id: "CAT-1" },
    );

    expect(updateLayerSelection).toHaveBeenCalledWith("UPL-CSV", ["default"]);
    expect(suggest).not.toHaveBeenCalled();
    expect(updateLayerColumns).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledOnce();
    expect(updateUpload).toHaveBeenCalledWith(
      "UPL-CSV",
      expect.objectContaining({
        catalogId: "CAT-1",
        datasetId: "DST-1",
        status: "configured",
      }),
    );
    expect(result.dataset_id).toBe("DST-1");
  });

  it("refuses a catalog with no field beyond its identity ones", async () => {
    loadSnapshot.mockResolvedValue({
      fields: [{ physical_name: "roads_id", is_id: true }],
    } as Awaited<ReturnType<typeof loadStandardSnapshot>>);

    await expect(
      associateUpload(new Request("http://localhost/"), "UPL-1", {
        catalog_id: "CAT-1",
      }),
    ).rejects.toThrow("needs an active table");
    expect(create).not.toHaveBeenCalled();
  });

  it("refuses an archived or unknown catalog", async () => {
    findCatalog.mockResolvedValue(null);

    await expect(
      associateUpload(new Request("http://localhost/"), "UPL-1", {
        catalog_id: "CAT-1",
      }),
    ).rejects.toThrow("Catalog not found");
  });
});
