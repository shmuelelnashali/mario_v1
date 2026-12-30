import "server-only";

import { dirname, join } from "node:path";

import { after } from "next/server";

import { loadConfig } from "@/core/config";
import { assertRateLimit } from "@/core/http/rate-limit";
import { createSystemId } from "@/core/ids";
import { logger } from "@/core/observability/logger";
import {
  buildUploadTempPath,
  ensureUploadTempRoot,
  removeUploadTempDir,
  sanitizeUploadFileName,
} from "@/core/storage/temp";
import { requireUserFromRequest } from "@/modules/identity/public";
import { requireUploadCapability } from "@/modules/runs/public";

import * as repo from "../../repository";
import { attachUploadToBatch } from "../batches";
import type {
  FileServiceMetadataBody,
  FileServiceMetadataResponse,
  FileServiceSourcesResponse,
  FileServiceUploadBody,
  FileServiceUploadsResponse,
} from "../../schemas";
import { toUploadResponse } from "../shared";
import {
  clearUploadMeasurement,
  setUploadMeasurement,
} from "../upload-measurement";
import { listConfiguredSources } from "./connection";
import { downloadFeaturesToCsv } from "./download-layer";
import { getFeaturesByQuery, type FeatureStream } from "./features";
import { buildUploadResponse, fetchMetadata } from "./metadata";
import { sourceSearchFields } from "./query-fields";
import { createFileSourceClient } from "./registry";
import { selectUploadUnits, type UploadUnit } from "./selection";

const DOWNLOADING_STATUS = "downloading";
const DOWNLOAD_FAILED_STATUS = "download_failed";

/** Id, display name, and search fields of each configured file service. */
export async function listFileServiceSources(
  request: Request,
): Promise<FileServiceSourcesResponse> {
  await requireUserFromRequest(request);
  return {
    sources: listConfiguredSources().map(({ id, name, queryFields }) => ({
      id,
      name,
      query_fields: queryFields,
    })),
  };
}

export async function fetchFileServiceMetadata(
  request: Request,
  sourceId: string,
  body: FileServiceMetadataBody,
): Promise<FileServiceMetadataResponse> {
  await requireUserFromRequest(request);
  const client = createFileSourceClient(sourceId);
  const files = await fetchMetadata(client, sourceSearchFields(sourceId, body));
  return buildUploadResponse(client, files);
}

type StartedDownload = {
  uploadId: string;
  fileName: string;
  tempPath: string;
  stream: FeatureStream;
};

async function runDownload(input: StartedDownload): Promise<void> {
  try {
    const downloaded = await downloadFeaturesToCsv({
      stream: input.stream,
      uploadId: input.uploadId,
      fileName: input.fileName,
      maxBytes: loadConfig().uploadMaxBytes,
      stagingPath: join(dirname(input.tempPath), "download.ndjson"),
      onProgress: (loaded, total) => {
        setUploadMeasurement(input.uploadId, { loaded, total });
      },
    });
    const row = await repo.updateUpload(input.uploadId, {
      status: "uploaded",
      sizeBytes: downloaded.sizeBytes,
      checksumSha256: downloaded.checksumSha256,
    });
    if (!row) {
      await removeUploadTempDir(input.uploadId);
    }
  } catch (error) {
    logger.error(
      { err: error, uploadId: input.uploadId },
      "file-service download failed",
    );
    await removeUploadTempDir(input.uploadId).catch(() => {});
    await repo
      .updateUpload(input.uploadId, { status: DOWNLOAD_FAILED_STATUS })
      .catch(() => null);
  } finally {
    clearUploadMeasurement(input.uploadId);
  }
}

async function runDownloads(downloads: StartedDownload[]): Promise<void> {
  for (const download of downloads) {
    await runDownload(download);
  }
}

function unitFileName(unit: UploadUnit): { original: string; safe: string } {
  const original = `${unit.name.replaceAll(/[/\\]/g, "_").slice(0, 170)}.csv`;
  return { original, safe: sanitizeUploadFileName(original) };
}

/**
 * Starts pulling the chosen layers into new uploads: one per layer, or one
 * per group when the layers are united. The feature count is read up front so
 * bad credentials, an unknown layer or an empty file fail this call; the pages
 * download after the response, with progress in `inspect_loaded` /
 * `inspect_total` (rows) while the status is `downloading`.
 */
export async function createFileServiceUploads(
  request: Request,
  sourceId: string,
  body: FileServiceUploadBody,
): Promise<FileServiceUploadsResponse> {
  const user = await requireUserFromRequest(request);
  await requireUploadCapability(request, body.catalog_id);
  await assertRateLimit({
    bucket: "ingestion.upload",
    key: user.id,
    limit: 20,
    windowMs: 60_000,
  });
  const units = selectUploadUnits({
    layers: body.layers,
    uniteLayers: body.unite_layers,
    queryFields: sourceSearchFields(sourceId, body.query_fields),
  });
  const client = createFileSourceClient(sourceId);
  const streams = await Promise.all(
    units.map((unit) => getFeaturesByQuery(client, unit.fields)),
  );

  await ensureUploadTempRoot();
  const firstUnit = units[0];
  if (!firstUnit) {
    throw new Error("No file-service layers to upload");
  }
  const firstName = unitFileName(firstUnit).original;
  const batch = await repo.insertUploadBatch({
    id: createSystemId("BAT"),
    name: firstName,
    uploadedBy: user.id,
    catalogId: body.catalog_id,
    fileCount: 0,
  });
  if (!batch) {
    throw new Error("Failed to persist upload batch");
  }
  const downloads: StartedDownload[] = [];
  const uploads = [];
  for (const [index, unit] of units.entries()) {
    const stream = streams[index] as FeatureStream;
    const uploadId = createSystemId("UPL");
    const names = unitFileName(unit);
    const tempPath = buildUploadTempPath(uploadId, names.safe);
    const row = await repo.insertUpload({
      id: uploadId,
      originalFileName: names.original,
      sizeBytes: 0,
      checksumSha256: null,
      tempPath,
      uploadedBy: user.id,
      status: DOWNLOADING_STATUS,
      batchId: batch.id,
      catalogId: body.catalog_id,
    });
    if (!row) {
      throw new Error("Failed to persist upload");
    }
    await attachUploadToBatch({
      batchId: batch.id,
      uploadedBy: user.id,
      fileName: names.original,
      catalogId: body.catalog_id,
    });
    setUploadMeasurement(uploadId, { loaded: 0, total: stream.total });
    downloads.push({ uploadId, fileName: names.safe, tempPath, stream });
    uploads.push(toUploadResponse(row));
  }
  after(() => runDownloads(downloads));
  return { uploads };
}
