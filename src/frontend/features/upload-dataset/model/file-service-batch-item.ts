import { copy } from "@/shared/copy";

import { startFileServiceUploads } from "../api/file-service";
import { followFileServiceUpload } from "./follow-file-service-upload";
import type { FileServiceUploadRequest } from "./types";
import type { UploadBatchItem } from "./upload-batch";
import { isUploadAbortError, submitFailureMessage } from "./upload-errors";

type CreatedUpload = Parameters<typeof followFileServiceUpload>[0]["upload"];

type Patch = (id: string, patch: Partial<UploadBatchItem>) => void;

export type StartedFileServiceUpload = {
  item: UploadBatchItem;
  upload: CreatedUpload;
};

/**
 * Creates the uploads for the planned items in one call and pairs them in
 * order. Items without an upload (or all of them when the call fails) are
 * marked failed.
 */
export async function startFileServiceBatch(input: {
  request: FileServiceUploadRequest;
  items: readonly UploadBatchItem[];
  patch: Patch;
}): Promise<StartedFileServiceUpload[]> {
  const outcome: { uploads: CreatedUpload[]; failure: unknown } =
    await startFileServiceUploads(input.request).then(
      (uploads) => ({ uploads, failure: null }),
      (failure: unknown) => ({ uploads: [], failure }),
    );
  const failure = outcome.failure ?? new Error(copy.upload.uploadFailed);
  const started: StartedFileServiceUpload[] = [];
  for (const [index, item] of input.items.entries()) {
    const upload = outcome.uploads[index];
    if (upload) {
      input.patch(item.id, { uploadId: upload.upload_id });
      started.push({ item, upload });
    } else {
      input.patch(item.id, {
        status: "failed",
        selected: false,
        error: submitFailureMessage(failure, null),
      });
    }
  }
  return started;
}

/** Follows the download and inspection of an upload the server created. */
export async function fileServiceBatchItem(input: {
  item: UploadBatchItem;
  upload: CreatedUpload;
  signal: AbortSignal;
  patch: Patch;
  onInspecting: () => void;
}): Promise<void> {
  try {
    const result = await followFileServiceUpload({
      upload: input.upload,
      signal: input.signal,
      onProgress: (progress) => {
        input.patch(input.item.id, { uploadProgress: progress });
      },
      onInspecting: () => {
        input.patch(input.item.id, { status: "inspecting" });
        input.onInspecting();
      },
    });
    input.patch(input.item.id, {
      uploadId: result.uploadId,
      status: "inspected",
      selected: true,
      uploadProgress: null,
    });
  } catch (caught) {
    if (isUploadAbortError(caught)) {
      throw caught;
    }
    input.patch(input.item.id, {
      status: "failed",
      selected: false,
      error: submitFailureMessage(caught, input.upload.upload_id),
    });
  }
}
