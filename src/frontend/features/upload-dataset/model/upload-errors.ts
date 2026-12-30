import { copy } from "@/shared/copy";

import { hebrewCsvStructureMessage } from "../lib/csv-structure-error";

export function isUploadAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

export function importFailureMessage(errorMessage: string | null): string {
  if (!errorMessage) {
    return copy.upload.failed;
  }
  const mapped = hebrewCsvStructureMessage(errorMessage) ?? errorMessage;
  return `${copy.upload.failed}: ${mapped}`;
}

export function submitFailureMessage(
  caught: unknown,
  createdUploadId: string | null,
): string {
  if (caught instanceof Error) {
    return caught.message;
  }
  return createdUploadId ? copy.upload.inspectFailed : copy.upload.uploadFailed;
}

export function isInFlightImport(status: string): boolean {
  return status === "importing" || status === "failed";
}
