import { configureApiClient } from "@/shared/api/client";
import { deleteIngestionUploadBatch } from "@/shared/api/generated";

export async function deleteUploadBatch(batchId: string): Promise<void> {
  configureApiClient();
  const { error } = await deleteIngestionUploadBatch({ path: { batchId } });
  if (error) {
    throw new Error("Failed to delete upload batch");
  }
}
