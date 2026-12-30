import { describe, expect, it, vi } from "vitest";

import type * as IngestionApi from "../api/ingestion";
import { uploadAndInspectFile } from "./inspect-uploaded-file";

const uploadFile = vi.fn();
const inspectUpload = vi.fn();
const fetchUpload = vi.fn();

vi.mock("../api/ingestion", async (importOriginal) => {
  const actual = await importOriginal<typeof IngestionApi>();
  return {
    ...actual,
    uploadFile: ((...args: Parameters<typeof actual.uploadFile>) =>
      uploadFile(...args) as ReturnType<
        typeof actual.uploadFile
      >) as typeof actual.uploadFile,
    inspectUpload: ((...args: Parameters<typeof actual.inspectUpload>) =>
      inspectUpload(...args) as ReturnType<
        typeof actual.inspectUpload
      >) as typeof actual.inspectUpload,
    fetchUpload: ((...args: Parameters<typeof actual.fetchUpload>) =>
      fetchUpload(...args) as ReturnType<
        typeof actual.fetchUpload
      >) as typeof actual.fetchUpload,
  };
});

describe("uploadAndInspectFile", () => {
  it("uploads, polls inspect progress, and returns the upload id", async () => {
    uploadFile.mockResolvedValue({
      upload_id: "UPL-1",
      size_bytes: 12,
    });
    fetchUpload.mockResolvedValue({
      inspect_loaded: 6,
      inspect_total: 12,
    });
    inspectUpload.mockResolvedValue({ layers: [] });
    const onUploaded = vi.fn();
    const onInspectProgress = vi.fn();

    const result = await uploadAndInspectFile({
      file: new File(["a,b"], "cities.csv", { type: "text/csv" }),
      batchId: "BAT-1",
      signal: new AbortController().signal,
      onUploaded,
      onProgress: vi.fn(),
      onInspectProgress,
    });

    expect(result.uploadId).toBe("UPL-1");
    expect(onUploaded).toHaveBeenCalledWith("UPL-1");
    expect(inspectUpload).toHaveBeenCalledWith(
      "UPL-1",
      expect.any(AbortSignal),
    );
  });
});
