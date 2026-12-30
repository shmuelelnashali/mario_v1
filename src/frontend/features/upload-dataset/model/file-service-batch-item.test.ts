import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { configureApiClient } from "@/shared/api/client";
import { copy } from "@/shared/copy";

import { server } from "../../../../../tests/msw/server";
import type * as FollowModule from "./follow-file-service-upload";
import {
  fileServiceBatchItem,
  startFileServiceBatch,
} from "./file-service-batch-item";
import type { FileServiceUploadRequest } from "./types";
import {
  createFileServiceBatchItem,
  type UploadBatchItem,
} from "./upload-batch";

const follow = vi.fn();

vi.mock("./follow-file-service-upload", async (importOriginal) => {
  const actual = await importOriginal<typeof FollowModule>();
  return {
    ...actual,
    followFileServiceUpload: ((
      ...args: Parameters<typeof actual.followFileServiceUpload>
    ) =>
      follow(...args) as ReturnType<
        typeof actual.followFileServiceUpload
      >) as typeof actual.followFileServiceUpload,
  };
});

const upload = { upload_id: "UPL-1", status: "downloading", inspect_total: 8 };

type Callbacks = {
  onProgress: (progress: { loaded: number; total: number }) => void;
  onInspecting: () => void;
};

function runItem() {
  const item = createFileServiceBatchItem("City / poles");
  const patches: Array<Partial<UploadBatchItem>> = [];
  const onInspecting = vi.fn();
  const promise = fileServiceBatchItem({
    item,
    upload,
    signal: new AbortController().signal,
    patch: (_id, patch) => {
      patches.push(patch);
    },
    onInspecting,
  });
  return { item, patches, promise, onInspecting };
}

describe("fileServiceBatchItem", () => {
  it("starts as a downloading CSV item", () => {
    expect(createFileServiceBatchItem("City / poles")).toMatchObject({
      file: null,
      name: "City / poles",
      status: "downloading",
      selected: true,
      extensionLabel: "CSV",
    });
  });

  it("reports progress and marks the item inspected", async () => {
    follow.mockImplementation((input: Callbacks) => {
      input.onProgress({ loaded: 4, total: 8 });
      input.onInspecting();
      return Promise.resolve({ uploadId: "UPL-1" });
    });

    const { patches, promise, onInspecting } = runItem();
    await promise;

    expect(onInspecting).toHaveBeenCalledOnce();
    expect(patches).toContainEqual({ uploadProgress: { loaded: 4, total: 8 } });
    expect(patches).toContainEqual({ status: "inspecting" });
    expect(patches.at(-1)).toMatchObject({
      uploadId: "UPL-1",
      status: "inspected",
    });
  });

  it("marks the item failed with the error message", async () => {
    follow.mockRejectedValue(new Error("שירות הקבצים אינו זמין"));

    const { patches, promise } = runItem();
    await promise;

    expect(patches.at(-1)).toEqual({
      status: "failed",
      selected: false,
      error: "שירות הקבצים אינו זמין",
    });
  });

  it("rethrows an abort", async () => {
    follow.mockRejectedValue(
      new DOMException("The operation was aborted.", "AbortError"),
    );
    await expect(runItem().promise).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});

const request: FileServiceUploadRequest = {
  sourceId: "files",
  catalogId: "CAT-1",
  queryField: "item_id",
  queryValue: "ITEM-1",
  uniteLayers: false,
  layers: [],
};

function uploadResponse(id: string) {
  return {
    upload_id: id,
    original_file_name: `${id}.csv`,
    size_bytes: 0,
    detected_format: null,
    status: "downloading",
    checksum_sha256: null,
    dataset_id: null,
    catalog_id: null,
    layers: [],
    run_id: null,
    inspect_loaded: 0,
    inspect_total: 3,
  };
}

describe("startFileServiceBatch", () => {
  it("pairs each item with its upload in order and records the upload id", async () => {
    configureApiClient();
    server.use(
      http.post("/api/ingestion/file-services/:sourceId/uploads", () =>
        HttpResponse.json(
          { uploads: [uploadResponse("UPL-A"), uploadResponse("UPL-B")] },
          { status: 201 },
        ),
      ),
    );
    const items = [
      createFileServiceBatchItem("a"),
      createFileServiceBatchItem("b"),
    ];
    const patch = vi.fn();

    const started = await startFileServiceBatch({ request, items, patch });

    expect(started.map((entry) => entry.upload.upload_id)).toEqual([
      "UPL-A",
      "UPL-B",
    ]);
    expect(patch).toHaveBeenCalledWith(items[1]?.id, { uploadId: "UPL-B" });
  });

  it("fails every item when the uploads cannot be created", async () => {
    configureApiClient();
    server.use(
      http.post("/api/ingestion/file-services/:sourceId/uploads", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Unprocessable Entity",
            status: 422,
            detail: "Cannot upload more than one target layer in one group",
          },
          {
            status: 422,
            headers: { "content-type": "application/problem+json" },
          },
        ),
      ),
    );
    const items = [createFileServiceBatchItem("a")];
    const patch = vi.fn();

    await expect(
      startFileServiceBatch({ request, items, patch }),
    ).resolves.toEqual([]);

    expect(patch).toHaveBeenCalledWith(items[0]?.id, {
      status: "failed",
      selected: false,
      error: copy.upload.fileServiceMixedTargetLayers,
    });
  });

  it("fails an item the server returned no upload for", async () => {
    configureApiClient();
    server.use(
      http.post("/api/ingestion/file-services/:sourceId/uploads", () =>
        HttpResponse.json(
          { uploads: [uploadResponse("UPL-A")] },
          { status: 201 },
        ),
      ),
    );
    const items = [
      createFileServiceBatchItem("a"),
      createFileServiceBatchItem("b"),
    ];
    const patch = vi.fn();

    const started = await startFileServiceBatch({ request, items, patch });

    expect(started).toHaveLength(1);
    expect(patch).toHaveBeenCalledWith(items[1]?.id, {
      status: "failed",
      selected: false,
      error: copy.upload.uploadFailed,
    });
  });
});
