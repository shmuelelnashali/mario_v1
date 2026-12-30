import { createHash } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/identity/public", () => ({
  requireUserFromRequest: vi.fn(() =>
    Promise.resolve({
      id: "user-1",
      isSuperAdmin: false,
    }),
  ),
}));

vi.mock("../../repository", () => ({
  insertUpload: vi.fn(),
  findUploadById: vi.fn(),
  deleteUploadById: vi.fn(),
  findUploadBatchById: vi.fn(),
  incrementUploadBatchFileCount: vi.fn(),
  updateUploadBatch: vi.fn(),
  listUploadsByBatchId: vi.fn(),
  deleteUploadBatchById: vi.fn(),
}));

import * as repo from "../../repository";
import { createUpload, discardUpload } from "../../service/upload";

const insertUpload = vi.mocked(repo.insertUpload);
const findUploadById = vi.mocked(repo.findUploadById);
const deleteUploadById = vi.mocked(repo.deleteUploadById);
const findUploadBatchById = vi.mocked(repo.findUploadBatchById);
const incrementUploadBatchFileCount = vi.mocked(
  repo.incrementUploadBatchFileCount,
);
const updateUploadBatch = vi.mocked(repo.updateUploadBatch);
const listUploadsByBatchId = vi.mocked(repo.listUploadsByBatchId);
const deleteUploadBatchById = vi.mocked(repo.deleteUploadBatchById);

const ownedBatch = {
  id: "BAT-1",
  name: "Upload",
  uploadedBy: "user-1",
  catalogId: null,
  fileCount: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
};
const fileBytes = Buffer.from("a,b\n1,2\n");

function fileRequest(name: string, content: Buffer): Request {
  const form = new FormData();
  form.set("file", new File([Uint8Array.from(content)], name));
  return new Request("http://localhost/api/ingestion/uploads?batch_id=BAT-1", {
    method: "POST",
    body: form,
  });
}

async function tempEntries(): Promise<string[]> {
  try {
    return await readdir(process.env.UPLOAD_TEMP_DIR ?? "");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

describe("createUpload", () => {
  let tempDir: string;

  beforeEach(async () => {
    process.env.MANAGE_DATABASE_URL =
      "postgres://mario:mario@localhost:5432/mario_manage";
    process.env.WORK_DATABASE_URL =
      "postgres://mario:mario@localhost:5434/mario_work";
    process.env.AUTH_JWT_SECRET = "dev-only-change-me-jwt-secret-32b";
    delete process.env.REDIS_URL;
    delete process.env.UPLOAD_MAX_BYTES;
    tempDir = await mkdtemp(join(tmpdir(), "mario-upload-"));
    process.env.UPLOAD_TEMP_DIR = tempDir;
    insertUpload.mockReset();
    findUploadBatchById.mockReset();
    incrementUploadBatchFileCount.mockReset();
    updateUploadBatch.mockReset();
    findUploadBatchById.mockResolvedValue(ownedBatch);
    incrementUploadBatchFileCount.mockResolvedValue({
      ...ownedBatch,
      fileCount: 1,
    });
    updateUploadBatch.mockResolvedValue(ownedBatch);
    insertUpload.mockImplementation((input) =>
      Promise.resolve({
        id: input.id,
        originalFileName: input.originalFileName,
        sizeBytes: input.sizeBytes,
        checksumSha256: input.checksumSha256,
        tempPath: input.tempPath,
        uploadedBy: input.uploadedBy,
        detectedFormat: null,
        status: "uploaded",
        datasetId: null,
        catalogId: null,
        batchId: input.batchId ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it("stores the streamed file and returns its checksum", async () => {
    const response = await createUpload(fileRequest("cities.csv", fileBytes));

    expect(response.original_file_name).toBe("cities.csv");
    expect(response.size_bytes).toBe(fileBytes.length);
    expect(response.checksum_sha256).toBe(
      createHash("sha256").update(fileBytes).digest("hex"),
    );
    expect(response.status).toBe("uploaded");
    const saved = insertUpload.mock.calls[0]?.[0];
    expect(saved?.tempPath).toBeTruthy();
    expect(await readFile(saved?.tempPath ?? "")).toEqual(fileBytes);
  });

  it("accepts a TSV upload the same way as CSV", async () => {
    const tsv = Buffer.from("name\tage\nAda\t36\n");
    const response = await createUpload(fileRequest("people.tsv", tsv));

    expect(response.original_file_name).toBe("people.tsv");
    expect(response.size_bytes).toBe(tsv.length);
    expect(insertUpload).toHaveBeenCalledOnce();
  });

  it("stores a GeoJSON upload", async () => {
    const response = await createUpload(
      fileRequest("parcels.geojson", fileBytes),
    );

    expect(response.original_file_name).toBe("parcels.geojson");
    expect(insertUpload).toHaveBeenCalledOnce();
  });

  it("rejects an upload that is not attached to a batch", async () => {
    const form = new FormData();
    form.set("file", new File([Uint8Array.from(fileBytes)], "cities.csv"));
    const request = new Request("http://localhost/api/ingestion/uploads", {
      method: "POST",
      body: form,
    });

    await expect(createUpload(request)).rejects.toThrow("batch_id is required");
    expect(insertUpload).not.toHaveBeenCalled();
  });

  it("rejects a disallowed extension before writing the file", async () => {
    await expect(
      createUpload(fileRequest("photo.png", fileBytes)),
    ).rejects.toThrow("Unsupported file extension");

    expect(insertUpload).not.toHaveBeenCalled();
    expect(await tempEntries()).toEqual([]);
  });

  it("rejects an oversized Content-Length before writing", async () => {
    const request = new Request("http://localhost/api/ingestion/uploads", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=----mario",
        "content-length": "999999999",
      },
      body: "tiny",
    });

    await expect(createUpload(request)).rejects.toThrow(
      "Upload exceeds size limit",
    );
    expect(insertUpload).not.toHaveBeenCalled();
    expect(await tempEntries()).toEqual([]);
  });

  it("rejects a file over the byte limit and leaves no temp dir", async () => {
    process.env.UPLOAD_MAX_BYTES = "4";

    await expect(
      createUpload(fileRequest("cities.csv", fileBytes)),
    ).rejects.toThrow("Upload exceeds size limit");

    expect(insertUpload).not.toHaveBeenCalled();
    expect(await tempEntries()).toEqual([]);
  });

  it("removes the temp dir when the upload row is not stored", async () => {
    insertUpload.mockResolvedValueOnce(undefined);

    await expect(
      createUpload(fileRequest("cities.csv", fileBytes)),
    ).rejects.toThrow("Failed to persist upload");
    expect(await tempEntries()).toEqual([]);
  });
});

describe("discardUpload", () => {
  let tempDir: string;

  beforeEach(async () => {
    process.env.MANAGE_DATABASE_URL =
      "postgres://mario:mario@localhost:5432/mario_manage";
    process.env.WORK_DATABASE_URL =
      "postgres://mario:mario@localhost:5434/mario_work";
    process.env.AUTH_JWT_SECRET = "dev-only-change-me-jwt-secret-32b";
    tempDir = await mkdtemp(join(tmpdir(), "mario-discard-"));
    process.env.UPLOAD_TEMP_DIR = tempDir;
    findUploadById.mockReset();
    deleteUploadById.mockReset();
    deleteUploadById.mockResolvedValue(true);
    listUploadsByBatchId.mockReset();
    deleteUploadBatchById.mockReset();
    updateUploadBatch.mockReset();
    listUploadsByBatchId.mockResolvedValue([]);
    deleteUploadBatchById.mockResolvedValue(true);
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  function ownedUpload(status: string) {
    return {
      id: "UPL-1",
      originalFileName: "cities.csv",
      sizeBytes: 10,
      checksumSha256: null,
      tempPath: join(tempDir, "UPL-1", "cities.csv"),
      uploadedBy: "user-1",
      detectedFormat: null,
      status,
      datasetId: null,
      catalogId: null,
      batchId: "BAT-1",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  it("removes temp files and deletes a pre-import upload", async () => {
    findUploadById.mockResolvedValue(ownedUpload("uploaded"));
    const uploadDir = join(tempDir, "UPL-1");
    await mkdir(uploadDir, { recursive: true });
    await writeFile(join(uploadDir, "cities.csv"), "a,b\n");

    await expect(
      discardUpload(
        new Request("http://localhost/api/ingestion/uploads/UPL-1"),
        "UPL-1",
      ),
    ).resolves.toEqual({ ok: true });
    expect(deleteUploadById).toHaveBeenCalledWith("UPL-1");
    expect(await tempEntries()).toEqual([]);
  });

  it("rejects discard while importing", async () => {
    findUploadById.mockResolvedValue(ownedUpload("importing"));

    await expect(
      discardUpload(
        new Request("http://localhost/api/ingestion/uploads/UPL-1"),
        "UPL-1",
      ),
    ).rejects.toThrow(/cannot be discarded/i);
    expect(deleteUploadById).not.toHaveBeenCalled();
  });
});
