import { describe, expect, it, vi } from "vitest";

import type * as IngestionApi from "../api/ingestion";
import { importUploadedFile } from "./import-uploaded-file";

const associateUpload = vi.fn();
const startImport = vi.fn();

vi.mock("../api/ingestion", async (importOriginal) => {
  const actual = await importOriginal<typeof IngestionApi>();
  return {
    ...actual,
    associateUpload: ((...args: Parameters<typeof actual.associateUpload>) =>
      associateUpload(...args) as ReturnType<
        typeof actual.associateUpload
      >) as typeof actual.associateUpload,
    startImport: ((...args: Parameters<typeof actual.startImport>) =>
      startImport(...args) as ReturnType<
        typeof actual.startImport
      >) as typeof actual.startImport,
  };
});

describe("importUploadedFile", () => {
  it("associates the upload and starts import", async () => {
    associateUpload.mockResolvedValue({ dataset_id: "DST-1" });
    startImport.mockResolvedValue({
      run_id: "RUN-1",
      dataset_id: "DST-1",
    });

    await expect(importUploadedFile("UPL-1", "CAT-1")).resolves.toEqual({
      datasetId: "DST-1",
      runId: "RUN-1",
    });
    expect(associateUpload).toHaveBeenCalledWith("UPL-1", "CAT-1");
    expect(startImport).toHaveBeenCalledWith("UPL-1");
  });
});
