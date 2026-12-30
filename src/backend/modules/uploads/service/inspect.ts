import "server-only";

import { ConflictError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { assertRateLimit } from "@/core/http/rate-limit";
import { toPhysicalColumnName } from "@/core/physical";

import { inferPgType } from "./infer-column-type";
import { inspectUploadFile, parseLayerSample } from "./parsers";
import { isGeometrySourceColumn } from "./parsers/geojson";
import { SAMPLE_ROWS } from "./parsers/sample-cache";
import * as repo from "../repository";
import type { InspectResponse } from "../schemas";
import { requireOwnedUpload, uploadWorkDir } from "./shared";
import {
  clearUploadMeasurement,
  setUploadMeasurement,
} from "./upload-measurement";

export async function inspectUpload(
  request: Request,
  uploadId: string,
): Promise<InspectResponse> {
  const { user, upload } = await requireOwnedUpload(request, uploadId);
  if (upload.status === "downloading" || upload.status === "download_failed") {
    throw new ConflictError(
      `Upload cannot be inspected while status is ${upload.status}`,
    );
  }
  await assertRateLimit({
    bucket: "ingestion.inspect",
    key: user.id,
    limit: 30,
    windowMs: 60_000,
  });

  const total = upload.sizeBytes;
  if (total > 0) {
    setUploadMeasurement(uploadId, { loaded: 0, total });
  }
  try {
    const result = await inspectUploadFile({
      filePath: upload.tempPath,
      fileName: upload.originalFileName,
      workDir: uploadWorkDir(upload.tempPath),
      onBytes: (loaded, byteTotal) => {
        if (byteTotal > 0) {
          setUploadMeasurement(uploadId, { loaded, total: byteTotal });
        }
      },
    });

    await repo.updateUpload(uploadId, {
      detectedFormat: result.format,
      status: "inspected",
    });
    await repo.replaceLayers(
      uploadId,
      result.layers.map((layer) => ({
        id: createSystemId("LYR"),
        sourceLayerKey: layer.key,
        displayName: layer.display_name,
        selected: result.layers.length === 1,
      })),
    );

    if (total > 0) {
      setUploadMeasurement(uploadId, { loaded: total, total });
    }

    return {
      upload_id: uploadId,
      format: result.format,
      layers: result.layers,
      notes: result.notes,
    };
  } finally {
    clearUploadMeasurement(uploadId);
  }
}

export async function suggestColumns(
  request: Request,
  uploadId: string,
  layerKey: string,
) {
  const { upload } = await requireOwnedUpload(request, uploadId);
  if (!upload.detectedFormat) {
    await inspectUpload(request, uploadId);
  }
  const refreshed = await repo.findUploadById(uploadId);
  if (!refreshed?.detectedFormat) {
    throw new Error("Inspect required");
  }
  const table = await parseLayerSample({
    format: refreshed.detectedFormat as "csv" | "json" | "xlsx" | "shp" | "gdb",
    filePath: refreshed.tempPath,
    workDir: uploadWorkDir(refreshed.tempPath),
    layerKey,
    maxRows: SAMPLE_ROWS,
  });
  return {
    layer_key: layerKey,
    columns: table.columns.map((sourceName, index) => ({
      source_name: sourceName,
      physical_name: toPhysicalColumnName(sourceName, index),
      pg_type: isGeometrySourceColumn(sourceName)
        ? "text"
        : inferPgType(table.rows.map((row) => row[sourceName] ?? "")),
      nullable: true,
      sample_values: table.rows.slice(0, 5).map((row) => row[sourceName] ?? ""),
    })),
  };
}
