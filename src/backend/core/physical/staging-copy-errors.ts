import "server-only";

import { ValidationError } from "../errors";

/**
 * Stable Problem Details `detail` for CSV structure failures (inspect + COPY).
 * Mapped to Hebrew in the upload-dataset UI.
 */
export const CSV_STRUCTURE_ERROR_DETAIL =
  "CSV parse failed. Confirm the file is UTF-8 CSV text, not a spreadsheet archive.";

/** True when a Postgres / driver error looks like bad CSV input to COPY. */
export function isCsvCopyStructureError(error: unknown): boolean {
  const message = errorMessage(error).toLowerCase();
  if (!message) {
    return false;
  }
  return (
    message.includes("extra data after last expected column") ||
    message.includes("missing data for column") ||
    message.includes("unterminated csv quoted field") ||
    message.includes("invalid byte sequence for encoding") ||
    (message.includes("copy") && message.includes("csv"))
  );
}

/**
 * Maps known CSV COPY failures to ValidationError; rethrows anything else.
 */
export function rethrowCopyFailure(error: unknown): never {
  if (isCsvCopyStructureError(error)) {
    throw new ValidationError(CSV_STRUCTURE_ERROR_DETAIL);
  }
  throw error;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return typeof error === "string" ? error : "";
}
