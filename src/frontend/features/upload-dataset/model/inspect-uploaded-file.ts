import { fetchUpload, inspectUpload, uploadFile } from "../api/ingestion";
import type { UploadByteProgress } from "../lib/upload-progress";

export async function uploadAndInspectFile(input: {
  file: File;
  batchId: string;
  signal: AbortSignal;
  onUploaded: (uploadId: string) => void;
  onProgress: (progress: UploadByteProgress) => void;
  onInspectProgress: (progress: UploadByteProgress) => void;
}): Promise<{ uploadId: string }> {
  const uploaded = await uploadFile(input.file, input.batchId, {
    signal: input.signal,
    onProgress: input.onProgress,
  });
  if (input.signal.aborted) {
    throw new DOMException("The operation was aborted.", "AbortError");
  }
  input.onUploaded(uploaded.upload_id);
  const inspectTotal =
    uploaded.size_bytes > 0 ? uploaded.size_bytes : input.file.size;
  input.onInspectProgress({ loaded: 0, total: inspectTotal });
  const pollInspect = window.setInterval(() => {
    void (async () => {
      try {
        const snapshot = await fetchUpload(uploaded.upload_id);
        if (
          typeof snapshot.inspect_loaded === "number" &&
          typeof snapshot.inspect_total === "number" &&
          snapshot.inspect_total > 0
        ) {
          input.onInspectProgress({
            loaded: snapshot.inspect_loaded,
            total: snapshot.inspect_total,
          });
        }
      } catch {}
    })();
  }, 200);
  try {
    await inspectUpload(uploaded.upload_id, input.signal);
    input.onInspectProgress({ loaded: inspectTotal, total: inspectTotal });
  } finally {
    window.clearInterval(pollInspect);
  }
  if (input.signal.aborted) {
    throw new DOMException("The operation was aborted.", "AbortError");
  }
  return { uploadId: uploaded.upload_id };
}
