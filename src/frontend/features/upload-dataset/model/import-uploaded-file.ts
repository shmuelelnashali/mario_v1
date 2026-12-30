import { associateUpload, startImport } from "../api/ingestion";

export async function importUploadedFile(
  uploadId: string,
  catalogId: string,
): Promise<{ datasetId: string; runId: string }> {
  const associated = await associateUpload(uploadId, catalogId);
  const started = await startImport(uploadId);
  return {
    datasetId: started.dataset_id ?? associated.dataset_id,
    runId: started.run_id,
  };
}
