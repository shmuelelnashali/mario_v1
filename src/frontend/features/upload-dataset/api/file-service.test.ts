import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { configureApiClient } from "@/shared/api/client";
import { copy } from "@/shared/copy";

import { server } from "../../../../../tests/msw/server";
import {
  fetchFileServiceMetadata,
  fetchFileServiceSources,
  fileServiceErrorMessage,
  startFileServiceUploads,
} from "./file-service";

function problem(detail: string, status = 503) {
  return { type: "about:blank", title: "Error", status, detail };
}

describe("fileServiceErrorMessage", () => {
  it.each([
    ["File service rejected the credentials", copy.upload.fileServiceRejected],
    ["File service is unreachable", copy.upload.fileServiceUnreachable],
    [
      "File service /features failed with HTTP 500",
      copy.upload.fileServiceUnreachable,
    ],
    ["Unknown file-upload source: nope", copy.upload.fileServiceNotConfigured],
    [
      "File-upload credentials are not configured (FILE_UPLOAD_USERNAME, FILE_UPLOAD_AUTHORIZATION)",
      copy.upload.fileServiceNotConfigured,
    ],
    [
      "Cannot upload more than one target layer in one group",
      copy.upload.fileServiceMixedTargetLayers,
    ],
    [
      "File or layer not found in the file service",
      copy.upload.fileServiceLayerNotFound,
    ],
    [
      "File has no features. Choose files with at least one",
      copy.upload.fileServiceNoFeatures,
    ],
  ])("maps %s", (detail, expected) => {
    expect(fileServiceErrorMessage(problem(detail), "fallback")).toBe(expected);
  });

  it("falls back for other problems and non-problems", () => {
    expect(fileServiceErrorMessage(problem("Something else"), "fallback")).toBe(
      "fallback",
    );
    expect(fileServiceErrorMessage(new Error("x"), "fallback")).toBe(
      "fallback",
    );
  });
});

function problemResponse(detail: string, status: number) {
  return HttpResponse.json(
    { type: "about:blank", title: "Error", status, detail },
    { status, headers: { "content-type": "application/problem+json" } },
  );
}

describe("file-service requests", () => {
  it("lists the configured sources", async () => {
    configureApiClient();
    server.use(
      http.get("/api/ingestion/file-services", () =>
        HttpResponse.json({
          sources: [{ id: "files", name: "Files", query_fields: ["item_id"] }],
        }),
      ),
    );
    await expect(fetchFileServiceSources()).resolves.toEqual([
      { id: "files", name: "Files", query_fields: ["item_id"] },
    ]);
  });

  it("explains a failed sources request", async () => {
    configureApiClient();
    server.use(
      http.get("/api/ingestion/file-services", () =>
        problemResponse("Server error", 500),
      ),
    );
    await expect(fetchFileServiceSources()).rejects.toThrow(
      copy.upload.apiSourcesFailed,
    );
  });

  it("posts the item id filter to the source's metadata route", async () => {
    configureApiClient();
    const seen: unknown[] = [];
    server.use(
      http.post(
        "/api/ingestion/file-services/:sourceId/metadata",
        async ({ request, params }) => {
          seen.push({ params, body: await request.json() });
          return HttpResponse.json({ success: true, layers: [] });
        },
      ),
    );
    await expect(
      fetchFileServiceMetadata("files", { item_id: ["ITEM-1"] }),
    ).resolves.toEqual([]);
    expect(seen).toEqual([
      { params: { sourceId: "files" }, body: { item_id: ["ITEM-1"] } },
    ]);
  });

  it("maps a metadata failure to Hebrew copy", async () => {
    configureApiClient();
    server.use(
      http.post("/api/ingestion/file-services/:sourceId/metadata", () =>
        problemResponse("File service rejected the credentials", 503),
      ),
    );
    await expect(
      fetchFileServiceMetadata("files", { item_id: ["ITEM-1"] }),
    ).rejects.toThrow(copy.upload.fileServiceRejected);
  });

  it("sends the chosen layers with their groups in one request", async () => {
    configureApiClient();
    const seen: unknown[] = [];
    server.use(
      http.post(
        "/api/ingestion/file-services/:sourceId/uploads",
        async ({ request }) => {
          seen.push(await request.json());
          return HttpResponse.json({ uploads: [] }, { status: 201 });
        },
      ),
    );
    await startFileServiceUploads({
      sourceId: "files",
      catalogId: "CAT-1",
      queryField: "item_id",
      queryValue: "ITEM-1",
      uniteLayers: true,
      layers: [
        {
          fileId: "city",
          layerName: "poles",
          groupId: 2,
          fileFeaturesCount: 9,
          label: "City / poles",
        },
      ],
    });
    expect(seen).toEqual([
      {
        catalog_id: "CAT-1",
        query_fields: { item_id: ["ITEM-1"] },
        unite_layers: true,
        layers: [
          {
            file_id: "city",
            layer_name: "poles",
            to_upload: true,
            group_id: 2,
            file_features_count: 9,
          },
        ],
      },
    ]);
  });

  it("maps an upload failure to Hebrew copy", async () => {
    configureApiClient();
    server.use(
      http.post("/api/ingestion/file-services/:sourceId/uploads", () =>
        problemResponse(
          "File has no features. Choose files with at least one",
          422,
        ),
      ),
    );
    await expect(
      startFileServiceUploads({
        sourceId: "files",
        catalogId: "CAT-1",
        queryField: "item_id",
        queryValue: "ITEM-1",
        uniteLayers: false,
        layers: [],
      }),
    ).rejects.toThrow(copy.upload.fileServiceNoFeatures);
  });
});
