import { configureApiClient } from "@/shared/api/client";
import {
  getIngestionUploadBatch,
  type IngestionUploadBatchDetail,
  type IngestionUploadBatchListItem,
  type IngestionUploadBatchListResponse,
} from "@/shared/api/generated";

export type {
  IngestionUploadBatchDetail,
  IngestionUploadBatchListItem,
  IngestionUploadBatchListResponse,
};

export async function fetchUploadBatch(
  batchId: string,
): Promise<IngestionUploadBatchDetail> {
  configureApiClient();
  const { data, error } = await getIngestionUploadBatch({ path: { batchId } });
  if (error || !data) {
    throw new Error("Failed to load upload batch");
  }
  return data;
}
