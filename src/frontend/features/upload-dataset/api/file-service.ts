import { configureApiClient, isProblem } from "@/shared/api/client";
import {
  createFileServiceUploads,
  fetchFileServiceMetadata as postFileServiceMetadata,
  listFileServiceSources,
} from "@/shared/api/generated";
import { copy } from "@/shared/copy";

import type {
  ApiUploadSource,
  FileServiceItem,
  FileServiceQueryField,
  FileServiceUploadRequest,
} from "../model/types";

const DETAIL_MESSAGES: ReadonlyArray<readonly [string, string]> = [
  [
    "Cannot upload more than one target layer in one group",
    copy.upload.fileServiceMixedTargetLayers,
  ],
  [
    "File has no features. Choose files with at least one",
    copy.upload.fileServiceNoFeatures,
  ],
  [
    "File or layer not found in the file service",
    copy.upload.fileServiceLayerNotFound,
  ],
];

export function fileServiceErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (!isProblem(error)) {
    return fallback;
  }
  const detail = error.detail ?? "";
  if (detail === "File service rejected the credentials") {
    return copy.upload.fileServiceRejected;
  }
  if (detail.startsWith("File service ")) {
    return copy.upload.fileServiceUnreachable;
  }
  if (
    detail.startsWith("Unknown file-upload source") ||
    detail.startsWith("File-upload credentials are not configured")
  ) {
    return copy.upload.fileServiceNotConfigured;
  }
  return DETAIL_MESSAGES.find(([known]) => known === detail)?.[1] ?? fallback;
}

export async function fetchFileServiceSources(): Promise<ApiUploadSource[]> {
  configureApiClient();
  const { data, error } = await listFileServiceSources();
  if (error || !data) {
    throw new Error(
      fileServiceErrorMessage(error, copy.upload.apiSourcesFailed),
    );
  }
  return data.sources;
}

export async function fetchFileServiceMetadata(
  sourceId: string,
  filters: Partial<Record<FileServiceQueryField, string[]>>,
): Promise<FileServiceItem[]> {
  configureApiClient();
  const { data, error } = await postFileServiceMetadata({
    path: { sourceId },
    body: filters,
  });
  if (error || !data) {
    throw new Error(fileServiceErrorMessage(error, copy.upload.apiFilesFailed));
  }
  return data.layers;
}

/** One upload per layer, or per group of layers when they are united. */
export async function startFileServiceUploads(
  request: FileServiceUploadRequest,
) {
  configureApiClient();
  const { data, error } = await createFileServiceUploads({
    path: { sourceId: request.sourceId },
    body: {
      catalog_id: request.catalogId,
      query_fields: { [request.queryField]: [request.queryValue] },
      unite_layers: request.uniteLayers,
      layers: request.layers.map((layer) => ({
        file_id: layer.fileId,
        layer_name: layer.layerName,
        to_upload: true,
        group_id: layer.groupId,
        file_features_count: layer.fileFeaturesCount,
      })),
    },
  });
  if (error || !data) {
    throw new Error(fileServiceErrorMessage(error, copy.upload.uploadFailed));
  }
  return data.uploads;
}
