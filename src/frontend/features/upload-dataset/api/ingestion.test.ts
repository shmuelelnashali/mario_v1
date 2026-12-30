import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { configureApiClient } from "@/shared/api/client";
import { copy } from "@/shared/copy";

import { server } from "../../../../../tests/msw/server";
import {
  associateUpload,
  discardUpload,
  fetchUpload,
  inspectUpload,
  startImport,
  uploadFile,
} from "./ingestion";

describe("ingestion api wrappers", () => {
  afterEach(() => {
    server.resetHandlers();
  });

  it("covers the upload wizard HTTP surface", async () => {
    configureApiClient();
    const file = new File(["a,b\n1,2\n"], "sample.csv", { type: "text/csv" });
    const uploaded = await uploadFile(file, "BAT-1");
    expect(uploaded.upload_id).toBe("UPL-1");

    await expect(discardUpload("UPL-1")).resolves.toBeUndefined();

    const inspected = await inspectUpload("UPL-1");
    expect(inspected.layers[0]?.key).toBe("default");

    const associated = await associateUpload("UPL-1", "CAT-MOCK-ROADS");
    expect(associated.dataset_id).toBe("DST-1");

    const started = await startImport("UPL-1");
    expect(started.run_id).toBe("RUN-1");
    expect(started.dataset_id).toBe("DST-1");
  });

  it("maps unsupported file extension Problem Details to Hebrew copy", async () => {
    server.use(
      http.post("/api/ingestion/uploads", () =>
        HttpResponse.json(
          {
            type: "https://mario.local/problems/validation-failed",
            title: "Unprocessable Entity",
            status: 422,
            detail: "Unsupported file extension",
          },
          { status: 422 },
        ),
      ),
    );
    configureApiClient();
    const file = new File(["plain"], "no-extension", { type: "text/plain" });
    await expect(uploadFile(file, "BAT-1")).rejects.toThrow(
      copy.upload.unsupportedExtension,
    );
  });

  it("maps unsupported ZIP inspect Problem Details to Hebrew copy", async () => {
    server.use(
      http.post("/api/ingestion/uploads/:uploadId/inspect", () =>
        HttpResponse.json(
          {
            type: "https://mario.local/problems/validation-failed",
            title: "Unprocessable Entity",
            status: 422,
            detail:
              "Unsupported ZIP archive. Upload CSV, JSON, XLSX, SHP, or GDB.",
          },
          { status: 422 },
        ),
      ),
    );
    configureApiClient();
    await expect(inspectUpload("UPL-1")).rejects.toThrow(
      copy.upload.unsupportedZip,
    );
  });

  it("maps CSV structure Problem Details to Hebrew copy", async () => {
    server.use(
      http.post("/api/ingestion/uploads/:uploadId/inspect", () =>
        HttpResponse.json(
          {
            type: "https://mario.local/problems/validation-failed",
            title: "Unprocessable Entity",
            status: 422,
            detail:
              "CSV parse failed. Confirm the file is UTF-8 CSV text, not a spreadsheet archive.",
          },
          { status: 422 },
        ),
      ),
    );
    configureApiClient();
    await expect(inspectUpload("UPL-1")).rejects.toThrow(
      copy.upload.invalidCsv,
    );
  });

  it("fetches upload resume payload", async () => {
    configureApiClient();
    const resume = await fetchUpload("UPL-1");
    expect(resume.upload_id).toBe("UPL-1");
    expect(resume.dataset_id).toBe("DST-1");
    expect(resume.run_id).toBe("RUN-1");
    expect(resume.layers[0]?.key).toBe("default");
  });
});
