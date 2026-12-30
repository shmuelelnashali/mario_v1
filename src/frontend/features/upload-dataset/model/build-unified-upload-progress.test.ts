import { describe, expect, it } from "vitest";

import { copy } from "@/shared/copy";

import { buildUnifiedUploadProgress } from "./build-unified-upload-progress";
import type { UploadProgressInput } from "./upload-progress";

const roads = {
  key: "roads",
  displayName: "כבישים",
  rowCountEstimate: 3,
  importedRows: 9,
};

function input(
  overrides: Partial<UploadProgressInput> = {},
): UploadProgressInput {
  return {
    phase: "importing",
    errorKind: null,
    uploadProgress: null,
    inspectProgress: null,
    uploadStartedAtMs: null,
    runStartedAtMs: null,
    nowMs: 0,
    layers: [roads],
    stage: null,
    runStatus: "running",
    errorMessage: null,
    ...overrides,
  };
}

describe("buildUnifiedUploadProgress", () => {
  it("maps upload phase to upload copy and byte-driven fill", () => {
    const view = buildUnifiedUploadProgress(
      input({
        phase: "uploading",
        layers: [],
        uploadProgress: { loaded: 50, total: 100 },
      }),
    );
    expect(view.title).toBe(copy.upload.stepUpload);
    expect(view.detail).toBe(copy.upload.stepUploadDetail);
    expect(view.fill).toBeCloseTo(0.05 * 0.5, 5);
    expect(view.counterLabel).toContain("/");
    expect(view.counterLabel).toContain(copy.upload.uploadedBytes);
    expect(view.isFailed).toBe(false);
  });

  it("keeps a single status during inspect even when layers are known", () => {
    const view = buildUnifiedUploadProgress(
      input({
        phase: "inspecting",
        layers: [roads],
        inspectProgress: { loaded: 10, total: 10 },
      }),
    );
    expect(view.title).toBe(copy.upload.stepInspect);
    expect(view.fill).toBeCloseTo(0.05 + 0.05, 5);
  });

  it("maps creating_tables to copy_raw copy without tables counter", () => {
    const view = buildUnifiedUploadProgress(
      input({
        stage: "creating_tables:roads",
        measuredLoaded: 2,
        measuredTotal: 2,
        measuredUnit: "tables",
      }),
    );
    expect(view.title).toContain(copy.upload.stepCopyRaw);
    expect(view.title).not.toContain(copy.upload.stepCreateTables);
    expect(view.counterLabel).toBeNull();
  });

  it("advances fill monotonically across import stages", () => {
    const reading = buildUnifiedUploadProgress(
      input({ stage: "reading_source:roads" }),
    );
    const copying = buildUnifiedUploadProgress(
      input({
        stage: "copying_raw:roads",
        measuredLoaded: 500,
        measuredTotal: 1000,
        measuredUnit: "rows",
      }),
    );
    const indexing = buildUnifiedUploadProgress(
      input({ stage: "indexing:roads" }),
    );
    const cleanup = buildUnifiedUploadProgress(input({ stage: "cleanup" }));
    const done = buildUnifiedUploadProgress(
      input({ stage: "done", runStatus: "completed" }),
    );

    expect(reading.fill).toBeLessThan(copying.fill);
    expect(copying.fill).toBeLessThan(indexing.fill);
    expect(indexing.fill).toBeLessThan(cleanup.fill);
    expect(cleanup.fill).toBeLessThanOrEqual(done.fill);
    expect(done.fill).toBe(1);
    expect(copying.counterLabel).toBe(`500 / 1000 ${copy.upload.measuredRows}`);
  });

  it("uses starting as first import status without empty title", () => {
    const view = buildUnifiedUploadProgress(input({ stage: "starting" }));
    expect(view.title).toContain(copy.upload.stepReadSource);
    expect(view.detail.length).toBeGreaterThan(0);
  });

  it("surfaces import failure with error message", () => {
    const view = buildUnifiedUploadProgress(
      input({
        stage: "indexing:roads",
        runStatus: "failed",
        errorKind: "import",
        errorMessage: "index failed",
      }),
    );
    expect(view.isFailed).toBe(true);
    expect(view.errorMessage).toBe("index failed");
    expect(view.title).toBe(copy.upload.failed);
  });
});
