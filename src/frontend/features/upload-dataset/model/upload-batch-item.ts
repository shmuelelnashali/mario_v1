import type { UploadByteProgress } from "../lib/upload-progress";
import { uploadAndInspectFile } from "./inspect-uploaded-file";
import type { UploadBatchItem } from "./upload-batch";
import { isUploadAbortError, submitFailureMessage } from "./upload-errors";

export async function uploadBatchItem(input: {
  item: UploadBatchItem;
  batchId: string;
  signal: AbortSignal;
  patch: (id: string, patch: Partial<UploadBatchItem>) => void;
  onInspecting: () => void;
  onUploaded: (uploadId: string) => void;
}): Promise<void> {
  const file = input.item.file;
  if (!file || input.signal.aborted) {
    return;
  }
  input.patch(input.item.id, {
    status: "uploading",
    uploadProgress: { loaded: 0, total: file.size },
    error: null,
  });
  let createdUploadId: string | null = null;
  try {
    const inspected = await uploadAndInspectFile({
      file,
      batchId: input.batchId,
      signal: input.signal,
      onProgress: (progress: UploadByteProgress) => {
        input.patch(input.item.id, { uploadProgress: progress });
      },
      onInspectProgress: (progress: UploadByteProgress) => {
        input.patch(input.item.id, {
          status: "inspecting",
          inspectProgress: progress,
        });
        input.onInspecting();
      },
      onUploaded: (nextUploadId) => {
        createdUploadId = nextUploadId;
        input.patch(input.item.id, {
          uploadId: nextUploadId,
          status: "inspecting",
        });
        input.onUploaded(nextUploadId);
      },
    });
    input.patch(input.item.id, {
      uploadId: inspected.uploadId,
      status: "inspected",
      selected: true,
      inspectProgress: null,
    });
  } catch (caught) {
    if (isUploadAbortError(caught)) {
      throw caught;
    }
    input.patch(input.item.id, {
      status: "failed",
      selected: false,
      error: submitFailureMessage(caught, createdUploadId),
    });
  }
}
