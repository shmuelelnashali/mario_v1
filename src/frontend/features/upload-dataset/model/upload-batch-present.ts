import type { UploadBatchItem } from "./upload-batch";
import { importFailureMessage } from "./upload-errors";
import type { UploadBusyPhase, UploadErrorKind } from "./wizard";

export function supportedPending(
  items: readonly UploadBatchItem[],
): UploadBatchItem[] {
  return items.filter((item) => item.supported && item.file);
}

export function selectedInspected(
  items: readonly UploadBatchItem[],
): UploadBatchItem[] {
  return items.filter(
    (item) => item.selected && item.status === "inspected" && item.uploadId,
  );
}

export function liveRowsPatch(
  layer: string | null,
  rows: number | null,
  current: Record<string, number>,
): Record<string, number> | null {
  if (!layer || typeof rows !== "number" || current[layer] === rows) {
    return null;
  }
  return { ...current, [layer]: rows };
}

export function presentUploadBatch(input: {
  runId: string | null;
  runStatus: string;
  runError: string | null;
  uploadPhase: UploadBusyPhase;
  uploadErrorKind: UploadErrorKind;
  error: string | null;
  files: readonly UploadBatchItem[];
  catalogId: string;
  isBusy: boolean;
}): {
  phase: UploadBusyPhase;
  errorKind: UploadErrorKind;
  error: string | null;
  canSubmit: boolean;
} {
  const isImportFailed = Boolean(input.runId) && input.runStatus === "failed";
  const phase: UploadBusyPhase = isImportFailed ? "idle" : input.uploadPhase;
  const errorKind: UploadErrorKind = isImportFailed
    ? "import"
    : input.uploadErrorKind;
  const error = isImportFailed
    ? importFailureMessage(input.runError)
    : input.error;
  return {
    phase,
    errorKind,
    error,
    canSubmit: canSubmitForPhase(input, phase),
  };
}

function canSubmitForPhase(
  input: {
    files: readonly UploadBatchItem[];
    catalogId: string;
    isBusy: boolean;
  },
  phase: UploadBusyPhase,
): boolean {
  if (input.isBusy) {
    return false;
  }
  return (
    phase === "idle" &&
    Boolean(input.catalogId) &&
    supportedPending(input.files).length > 0
  );
}
