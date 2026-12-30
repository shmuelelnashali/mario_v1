import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const scheduled: Array<() => Promise<void>> = [];

vi.mock("next/server", () => ({
  after: vi.fn((task: () => Promise<void>) => {
    scheduled.push(task);
  }),
}));

vi.mock("@/modules/identity/public", () => ({
  requireUserFromRequest: vi.fn(() =>
    Promise.resolve({ id: "user-1", isSuperAdmin: false }),
  ),
}));

vi.mock("@/modules/runs/public", () => ({
  findLatestIngestionRunIdByUpload: vi.fn(() => Promise.resolve(null)),
  requireUploadCapability: vi.fn(() => Promise.resolve()),
}));

vi.mock("../../../repository", () => ({
  insertUpload: vi.fn(),
  updateUpload: vi.fn(),
  insertUploadBatch: vi.fn(),
  findUploadBatchById: vi.fn(),
  incrementUploadBatchFileCount: vi.fn(),
  updateUploadBatch: vi.fn(),
}));

import { requireUploadCapability } from "@/modules/runs/public";

import * as repo from "../../../repository";
import {
  createFileServiceUploads,
  fetchFileServiceMetadata,
  listFileServiceSources,
} from "../../../service/file-service";
import { readUploadMeasurement } from "../../../service/upload-measurement";

const insertUpload = vi.mocked(repo.insertUpload);
const updateUpload = vi.mocked(repo.updateUpload);

type Route = (body: Record<string, unknown>) => unknown;

function stubFileService(routes: Record<string, Route>) {
  const fetchMock = vi.fn((url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const route = routes[path];
    if (!route) {
      return Promise.resolve(new Response("{}", { status: 404 }));
    }
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    return Promise.resolve(Response.json(route(body)));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const request = new Request("http://localhost/api/ingestion/file-services/x");
let tempDir = "";

beforeEach(async () => {
  process.env.MANAGE_DATABASE_URL =
    "postgres://mario:mario@localhost:5432/mario_manage";
  process.env.WORK_DATABASE_URL =
    "postgres://mario:mario@localhost:5434/mario_work";
  process.env.AUTH_JWT_SECRET = "dev-only-change-me-jwt-secret-32b";
  delete process.env.REDIS_URL;
  process.env.FILE_UPLOAD_SOURCES = JSON.stringify([
    {
      id: "files",
      name: "Files",
      base_api: "http://files.test",
      username: "reader",
      authorization: "secret",
    },
  ]);
  tempDir = await mkdtemp(join(tmpdir(), "mario-file-service-"));
  process.env.UPLOAD_TEMP_DIR = tempDir;
  scheduled.length = 0;
  vi.mocked(requireUploadCapability).mockClear();
  insertUpload.mockReset();
  vi.mocked(repo.insertUploadBatch).mockReset();
  vi.mocked(repo.findUploadBatchById).mockReset();
  vi.mocked(repo.incrementUploadBatchFileCount).mockReset();
  vi.mocked(repo.updateUploadBatch).mockReset();
  vi.mocked(repo.insertUploadBatch).mockImplementation((input) =>
    Promise.resolve({
      id: input.id,
      name: input.name,
      uploadedBy: input.uploadedBy,
      catalogId: input.catalogId ?? null,
      fileCount: input.fileCount ?? 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  );
  vi.mocked(repo.findUploadBatchById).mockImplementation((id) =>
    Promise.resolve({
      id,
      name: "poles.csv",
      uploadedBy: "user-1",
      catalogId: "CAT-1",
      fileCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  );
  vi.mocked(repo.incrementUploadBatchFileCount).mockImplementation((id) =>
    Promise.resolve({
      id,
      name: "poles.csv",
      uploadedBy: "user-1",
      catalogId: "CAT-1",
      fileCount: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  );
  vi.mocked(repo.updateUploadBatch).mockResolvedValue({} as never);
  insertUpload.mockImplementation((input) =>
    Promise.resolve({
      id: input.id,
      originalFileName: input.originalFileName,
      sizeBytes: input.sizeBytes,
      checksumSha256: input.checksumSha256,
      tempPath: input.tempPath,
      uploadedBy: input.uploadedBy,
      detectedFormat: null,
      status: input.status ?? "uploaded",
      datasetId: null,
      catalogId: input.catalogId ?? null,
      batchId: input.batchId ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  );
  updateUpload.mockReset();
  updateUpload.mockResolvedValue({} as never);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(tempDir, { recursive: true, force: true });
  for (const key of ["FILE_UPLOAD_SOURCES", "UPLOAD_TEMP_DIR"]) {
    delete process.env[key];
  }
});

function featureRow(id: string, layer: string, fileId: string) {
  return {
    geometry: "POINT (1 2)",
    feature_id: id,
    layer_name: layer,
    file_id: fileId,
    feature_attributes: JSON.stringify([{ key: "name", value: id }]),
  };
}

function layerChoice(overrides: Record<string, unknown>) {
  return {
    file_id: "FILE-1",
    layer_name: "poles",
    to_upload: true,
    group_id: 1,
    file_features_count: 2,
    ...overrides,
  };
}

const uploadBody = {
  catalog_id: "CAT-1",
  query_fields: { item_id: ["ITEM-1"] },
  unite_layers: false,
  layers: [layerChoice({})],
  give_suggestion: true,
  apply_tagging_suggestions: false,
  layers_to_insert: [],
};

describe("listFileServiceSources", () => {
  it("returns the id, name and query fields of each source", async () => {
    await expect(listFileServiceSources(request)).resolves.toEqual({
      sources: [{ id: "files", name: "Files", query_fields: ["item_id"] }],
    });
  });
});

describe("fetchFileServiceMetadata", () => {
  it("returns the files of an item with counts and groups", async () => {
    stubFileService({
      "/getFiles": () => ({
        results: [
          {
            file_id: "FILE-1",
            item_id: "ITEM-1",
            file_name: "city.gdb",
            file_feturecount: 2,
            layer: [
              {
                name: "poles",
                fields: [{ alias: "Name", key: "name" }],
                spatialReference: { name: "WGS 84" },
                geometryType: "Point",
              },
            ],
          },
        ],
      }),
      "/countEntities": () => ({ count: 2 }),
    });

    const response = await fetchFileServiceMetadata(request, "files", {
      item_id: ["ITEM-1"],
    });

    expect(response.layers).toHaveLength(1);
    expect(response.layers[0]?.files[0]?.layers[0]).toMatchObject({
      layer_name: "poles",
      layer_features_count: 2,
      spatial_reference_name: "WGS 84",
      group_id: 1,
    });
  });

  it("rejects an unknown source", async () => {
    await expect(
      fetchFileServiceMetadata(request, "nope", { item_id: ["ITEM-1"] }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("searches by file_id when the source allows that field", async () => {
    process.env.FILE_UPLOAD_SOURCES = JSON.stringify([
      {
        id: "files",
        name: "Files",
        base_api: "http://files.test",
        username: "reader",
        authorization: "secret",
        query_fields: ["file_id"],
      },
    ]);
    const fetchMock = stubFileService({
      "/getFiles": () => ({ results: [] }),
    });

    await fetchFileServiceMetadata(request, "files", {
      file_id: ["FILE-1"],
    });

    const body = JSON.parse(
      fetchMock.mock.calls[0]?.[1].body as string,
    ) as Record<string, unknown>;
    expect(body).toMatchObject({ file_id: { match: ["FILE-1"] } });
  });

  it("rejects a query field the source does not allow", async () => {
    await expect(
      fetchFileServiceMetadata(request, "files", { file_id: ["FILE-1"] }),
    ).rejects.toMatchObject({
      status: 422,
      message: "Query field is not configured for this source: file_id",
    });
  });
});

describe("createFileServiceUploads", () => {
  it("creates a downloading upload and fills it in the background", async () => {
    const fetchMock = stubFileService({
      "/countEntities": () => ({ count: 2 }),
      "/features": (body) => ({
        results: [
          featureRow(String(Number(body.page ?? 1)), "poles", "FILE-1"),
        ],
        hasMoreResults: body.page === undefined,
        nextPage: body.page === undefined ? 2 : null,
      }),
    });

    const { uploads } = await createFileServiceUploads(
      request,
      "files",
      uploadBody,
    );

    expect(requireUploadCapability).toHaveBeenCalledWith(request, "CAT-1");
    expect(uploads).toHaveLength(1);
    const [upload] = uploads;
    expect(upload?.status).toBe("downloading");
    expect(upload?.original_file_name).toBe("poles.csv");
    expect(upload?.inspect_total).toBe(2);
    expect(insertUpload).toHaveBeenCalledWith(
      expect.objectContaining({ status: "downloading", sizeBytes: 0 }),
    );
    expect(scheduled).toHaveLength(1);
    const countBody = JSON.parse(
      fetchMock.mock.calls[0]?.[1].body as string,
    ) as Record<string, unknown>;
    expect(countBody).toMatchObject({
      item_id: { match: ["ITEM-1"] },
      layer_name: { match: ["poles"] },
      file_id: { match: ["FILE-1"] },
    });

    await scheduled[0]?.();

    expect(updateUpload).toHaveBeenCalledWith(
      upload?.upload_id,
      expect.objectContaining({ status: "uploaded" }),
    );
    expect(readUploadMeasurement(upload?.upload_id ?? "")).toBeNull();
  });

  it("makes one upload per group when layers are united", async () => {
    stubFileService({
      "/countEntities": () => ({ count: 2 }),
      "/features": (body) => ({
        results: [featureRow("1", "poles", "FILE-1")],
        hasMoreResults: false,
        nextPage: null,
        echo: body,
      }),
    });

    const { uploads } = await createFileServiceUploads(request, "files", {
      ...uploadBody,
      unite_layers: true,
      layers: [
        layerChoice({ file_id: "FILE-1", layer_name: "poles", group_id: 1 }),
        layerChoice({ file_id: "FILE-2", layer_name: "poles", group_id: 1 }),
        layerChoice({ file_id: "FILE-1", layer_name: "roads", group_id: 2 }),
        layerChoice({ layer_name: "skipped", group_id: 2, to_upload: false }),
      ],
    });

    expect(uploads.map((upload) => upload.original_file_name)).toEqual([
      "poles.csv",
      "roads.csv",
    ]);
    expect(repo.insertUploadBatch).toHaveBeenCalledOnce();
    const batchId = vi.mocked(repo.insertUploadBatch).mock.calls[0]?.[0].id;
    expect(insertUpload).toHaveBeenCalledTimes(2);
    expect(insertUpload.mock.calls[0]?.[0].batchId).toBe(batchId);
    expect(insertUpload.mock.calls[1]?.[0].batchId).toBe(batchId);
    expect(scheduled).toHaveLength(1);
    await scheduled[0]?.();
    expect(updateUpload).toHaveBeenCalledTimes(2);
  });

  it("marks the upload failed when a page fails", async () => {
    stubFileService({
      "/countEntities": () => ({ count: 3 }),
      "/features": () => ({ results: "broken" }),
    });

    const { uploads } = await createFileServiceUploads(
      request,
      "files",
      uploadBody,
    );
    const uploadId = uploads[0]?.upload_id ?? "";
    await scheduled[0]?.();

    expect(updateUpload).toHaveBeenCalledWith(uploadId, {
      status: "download_failed",
    });
    expect(existsSync(join(tempDir, uploadId))).toBe(false);
  });

  it("rejects a file without features before creating an upload", async () => {
    stubFileService({ "/countEntities": () => ({ count: 0 }) });
    await expect(
      createFileServiceUploads(request, "files", uploadBody),
    ).rejects.toThrow("File has no features. Choose files with at least one");
    expect(insertUpload).not.toHaveBeenCalled();
  });

  it("rejects a group with more than one target layer", async () => {
    stubFileService({ "/countEntities": () => ({ count: 2 }) });
    await expect(
      createFileServiceUploads(request, "files", {
        ...uploadBody,
        unite_layers: true,
        layers: [
          layerChoice({ upload_database_layer: "a" }),
          layerChoice({ file_id: "FILE-2", upload_database_layer: "b" }),
        ],
      }),
    ).rejects.toThrow("Cannot upload more than one target layer in one group");
    expect(insertUpload).not.toHaveBeenCalled();
  });

  it("uploads with file_id when the source allows that field", async () => {
    process.env.FILE_UPLOAD_SOURCES = JSON.stringify([
      {
        id: "files",
        name: "Files",
        base_api: "http://files.test",
        username: "reader",
        authorization: "secret",
        query_fields: ["file_id"],
      },
    ]);
    const fetchMock = stubFileService({
      "/countEntities": () => ({ count: 2 }),
      "/features": () => ({
        results: [featureRow("1", "poles", "FILE-1")],
        hasMoreResults: false,
        nextPage: null,
      }),
    });

    await createFileServiceUploads(request, "files", {
      ...uploadBody,
      query_fields: { file_id: ["FILE-1"] },
    });

    const countBody = JSON.parse(
      fetchMock.mock.calls[0]?.[1].body as string,
    ) as Record<string, unknown>;
    expect(countBody).toMatchObject({
      file_id: { match: ["FILE-1"] },
    });
    await scheduled[0]?.();
  });

  it("does not call the file service when the catalog is not allowed", async () => {
    vi.mocked(requireUploadCapability).mockRejectedValueOnce(
      new Error("forbidden"),
    );
    const fetchMock = stubFileService({});
    await expect(
      createFileServiceUploads(request, "files", uploadBody),
    ).rejects.toThrow("forbidden");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
