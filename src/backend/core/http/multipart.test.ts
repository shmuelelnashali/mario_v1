import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { writeUploadTempFile } from "../storage/temp";
import { readMultipartFile } from "./multipart";

const bytes = Buffer.from("a,b\n1,2\n");

function fileRequest(name: string, content: Buffer): Request {
  const form = new FormData();
  form.set("file", new File([Uint8Array.from(content)], name));
  return new Request("http://localhost/api/ingestion/uploads", {
    method: "POST",
    body: form,
  });
}

describe("readMultipartFile", () => {
  let tempDir: string;

  beforeEach(async () => {
    process.env.MANAGE_DATABASE_URL =
      "postgres://mario:mario@localhost:5432/mario_manage";
    process.env.WORK_DATABASE_URL =
      "postgres://mario:mario@localhost:5434/mario_work";
    process.env.AUTH_JWT_SECRET = "dev-only-change-me-jwt-secret-32b";
    delete process.env.UPLOAD_MAX_BYTES;
    tempDir = await mkdtemp(join(tmpdir(), "mario-multipart-"));
    process.env.UPLOAD_TEMP_DIR = tempDir;
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it("streams the file part to disk with its checksum", async () => {
    const part = await readMultipartFile(fileRequest("cities.csv", bytes), {
      maxBytes: 1024,
    });
    const written = await writeUploadTempFile({
      uploadId: "UPL-stream",
      fileName: part.fileName,
      stream: part.stream,
      maxBytes: 1024,
    });

    expect(part.fileName).toBe("cities.csv");
    expect(await readFile(written.tempPath)).toEqual(bytes);
    expect(written.sizeBytes).toBe(bytes.length);
    expect(written.checksumSha256).toBe(
      createHash("sha256").update(bytes).digest("hex"),
    );
  });

  it("rejects a body that has no file part", async () => {
    const form = new FormData();
    form.set("note", "hello");
    const request = new Request("http://localhost/api/ingestion/uploads", {
      method: "POST",
      body: form,
    });

    await expect(
      readMultipartFile(request, { maxBytes: 1024 }),
    ).rejects.toThrow("Multipart field 'file' is required");
  });

  it("rejects an oversized Content-Length before parsing the body", async () => {
    const request = new Request("http://localhost/api/ingestion/uploads", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=----mario",
        "content-length": "999999999",
      },
      body: "tiny",
    });

    await expect(readMultipartFile(request, { maxBytes: 64 })).rejects.toThrow(
      "Upload exceeds size limit",
    );
  });
});
