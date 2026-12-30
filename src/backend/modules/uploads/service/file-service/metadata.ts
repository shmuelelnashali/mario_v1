import "server-only";

import type { FileServiceMetadataResponse } from "../../schemas";
import type {
  FileServiceClient,
  FileServiceFileInfo,
  QueryFields,
} from "./types";

const COUNT_CONCURRENCY = 8;

type FileMetadata =
  FileServiceMetadataResponse["layers"][number]["files"][number];

/** Maps `items` with at most `limit` calls in flight, keeping the order. */
async function mapWithLimit<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function lane(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index] as T);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => lane()),
  );
  return results;
}

/** Metadata of the files matching the search fields. */
export function fetchMetadata(
  client: FileServiceClient,
  fields: QueryFields,
): Promise<FileServiceFileInfo[]> {
  return client.getFiles(fields);
}

/**
 * Layers with the same set of field keys share a group id; each new set gets
 * the next id, starting from 1. Field order does not matter.
 */
function assignGroupIds(files: readonly FileServiceFileInfo[]) {
  const ids = new Map<string, number>();
  const groupOf = (keys: readonly string[]): number => {
    const signature = JSON.stringify([...new Set(keys)].sort());
    let id = ids.get(signature);
    if (id === undefined) {
      id = ids.size + 1;
      ids.set(signature, id);
    }
    return id;
  };
  return files.map((file) =>
    file.layer.map((layer) => groupOf(layer.fields.map((field) => field.key))),
  );
}

/** Hook for layers already present in the system; none are known yet. */
function existingLayerName(
  md5: string | null,
  layerName: string,
): string | null {
  void md5;
  void layerName;
  return null;
}

/**
 * The upload UI's source of truth: every layer with its feature count and
 * group id, with the files grouped by item.
 */
export async function buildUploadResponse(
  client: FileServiceClient,
  files: readonly FileServiceFileInfo[],
): Promise<FileServiceMetadataResponse> {
  const groupIds = assignGroupIds(files);
  const pairs = files.flatMap((file, fileIndex) =>
    file.layer.map((layer, layerIndex) => ({
      file,
      layer,
      groupId: groupIds[fileIndex]?.[layerIndex] ?? 1,
    })),
  );
  const counts = await mapWithLimit(
    pairs,
    COUNT_CONCURRENCY,
    ({ file, layer }) =>
      client.countEntities({
        item_id: [file.item_id],
        file_id: [file.file_id],
        layer_name: [layer.name],
      }),
  );
  const countByLayer = new Map(
    pairs.map((pair, index) => [pair.layer, counts[index] ?? 0] as const),
  );

  const byItem = new Map<string, FileMetadata[]>();
  for (const [fileIndex, file] of files.entries()) {
    const entry: FileMetadata = {
      file_id: file.file_id,
      file_name: file.file_name,
      file_path: file.file_path,
      file_md5: file.file_md5,
      extension: file.extension,
      record_collection_time: file.record_collection_time,
      create_date: file.create_date,
      last_modified_date: file.last_modified_date,
      file_features_count: file.file_features_count,
      layers: file.layer.map((layer, layerIndex) => ({
        layer_name: layer.name,
        layer_features_count: countByLayer.get(layer) ?? 0,
        spatial_reference_name: layer.spatialReference?.name ?? null,
        geometry_type: layer.geometryType,
        exist_layer: existingLayerName(file.file_md5, layer.name),
        group_id: groupIds[fileIndex]?.[layerIndex] ?? 1,
      })),
    };
    byItem.set(file.item_id, [...(byItem.get(file.item_id) ?? []), entry]);
  }
  return {
    success: true,
    layers: [...byItem.entries()].map(([item_id, itemFiles]) => ({
      item_id,
      files: itemFiles,
    })),
  };
}
