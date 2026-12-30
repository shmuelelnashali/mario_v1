import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { configureApiClient } from "@/shared/api/client";
import { copy } from "@/shared/copy";

import { server } from "../../../../../tests/msw/server";
import type * as IngestionApi from "../api/ingestion";
import { followFileServiceUpload } from "./follow-file-service-upload";

const inspectUpload = vi.fn();

vi.mock("../api/ingestion", async (importOriginal) => {
  const actual = await importOriginal<typeof IngestionApi>();
  return {
    ...actual,
    inspectUpload: ((...args: Parameters<typeof actual.inspectUpload>) =>
      inspectUpload(...args) as ReturnType<
        typeof actual.inspectUpload
      >) as typeof actual.inspectUpload,
  };
});

function uploadSnapshot(overrides: Record<string, unknown>) {
  return {
    upload_id: "UPL-1",
    original_file_name: "poles.csv",
    size_bytes: 0,
    detected_format: null,
    status: "downloading",
    checksum_sha256: null,
    dataset_id: null,
    catalog_id: null,
    layers: [],
    run_id: null,
    inspect_loaded: null,
    inspect_total: null,
    ...overrides,
  };
}

function stubPolling(snapshots: Array<Record<string, unknown>>) {
  inspectUpload.mockReset();
  inspectUpload.mockResolvedValue({ layers: [] });
  let poll = 0;
  server.use(
    http.get("/api/ingestion/uploads/:uploadId", () => {
      const snapshot = snapshots[Math.min(poll, snapshots.length - 1)];
      poll += 1;
      return HttpResponse.json(uploadSnapshot(snapshot ?? {}));
    }),
  );
  return inspectUpload;
}

function run(overrides: { signal?: AbortSignal } = {}) {
  const callbacks = { onProgress: vi.fn(), onInspecting: vi.fn() };
  const promise = followFileServiceUpload({
    upload: { upload_id: "UPL-1", status: "downloading", inspect_total: 10 },
    signal: overrides.signal ?? new AbortController().signal,
    pollIntervalMs: 1,
    ...callbacks,
  });
  return { promise, callbacks };
}

describe("followFileServiceUpload", () => {
  it("follows the download by rows, then inspects the upload", async () => {
    configureApiClient();
    const inspected = stubPolling([
      { inspect_loaded: 5, inspect_total: 10 },
      { status: "uploaded" },
    ]);

    const { promise, callbacks } = run();

    await expect(promise).resolves.toEqual({ uploadId: "UPL-1" });
    expect(callbacks.onProgress).toHaveBeenCalledWith({ loaded: 0, total: 10 });
    expect(callbacks.onProgress).toHaveBeenCalledWith({ loaded: 5, total: 10 });
    expect(callbacks.onInspecting).toHaveBeenCalledOnce();
    expect(inspected).toHaveBeenCalledOnce();
  });

  it("inspects at once when the upload is already downloaded", async () => {
    configureApiClient();
    const inspected = stubPolling([{ status: "uploaded" }]);

    await expect(
      followFileServiceUpload({
        upload: { upload_id: "UPL-1", status: "uploaded" },
        signal: new AbortController().signal,
        onProgress: vi.fn(),
        onInspecting: vi.fn(),
      }),
    ).resolves.toEqual({ uploadId: "UPL-1" });
    expect(inspected).toHaveBeenCalledOnce();
  });

  it("fails when the background download fails", async () => {
    configureApiClient();
    const inspected = stubPolling([{ status: "download_failed" }]);

    await expect(run().promise).rejects.toThrow(copy.upload.downloadFailed);
    expect(inspected).not.toHaveBeenCalled();
  });

  it("stops polling when aborted", async () => {
    configureApiClient();
    stubPolling([{ inspect_loaded: 1, inspect_total: 10 }]);
    const controller = new AbortController();
    const { promise, callbacks } = run({ signal: controller.signal });
    callbacks.onProgress.mockImplementation(() => {
      controller.abort();
    });

    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
  });
});
