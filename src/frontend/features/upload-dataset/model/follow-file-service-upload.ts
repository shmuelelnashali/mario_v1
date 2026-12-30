import { copy } from "@/shared/copy";

import { fetchUpload, inspectUpload } from "../api/ingestion";
import type { UploadByteProgress } from "../lib/upload-progress";

const POLL_INTERVAL_MS = 500;

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      window.clearTimeout(timer);
      reject(abortError());
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

type CreatedUpload = {
  upload_id: string;
  status: string;
  inspect_total?: number | null;
};

/**
 * Follow the background download of a file-service upload (rows against the
 * feature count), then inspect it like any uploaded file.
 */
export async function followFileServiceUpload(input: {
  upload: CreatedUpload;
  signal: AbortSignal;
  onProgress: (progress: UploadByteProgress) => void;
  onInspecting: () => void;
  pollIntervalMs?: number;
}): Promise<{ uploadId: string }> {
  const { upload } = input;
  if (typeof upload.inspect_total === "number") {
    input.onProgress({ loaded: 0, total: upload.inspect_total });
  }

  let status = upload.status;
  while (status === "downloading") {
    await wait(input.pollIntervalMs ?? POLL_INTERVAL_MS, input.signal);
    const snapshot = await fetchUpload(upload.upload_id);
    status = snapshot.status;
    if (
      typeof snapshot.inspect_loaded === "number" &&
      typeof snapshot.inspect_total === "number"
    ) {
      input.onProgress({
        loaded: snapshot.inspect_loaded,
        total: snapshot.inspect_total,
      });
    }
  }
  if (status !== "uploaded") {
    throw new Error(copy.upload.downloadFailed);
  }

  input.onInspecting();
  await inspectUpload(upload.upload_id, input.signal);
  if (input.signal.aborted) {
    throw abortError();
  }
  return { uploadId: upload.upload_id };
}
