import { StandardApiError } from "../api/standard-api-error";
import { copy } from "@/shared/copy";

const errors = copy.standard.editor.errors;

/** User-facing message for a failed standard-editor request (always from `shared/copy`). */
export function standardErrorMessage(error: unknown): string {
  if (!(error instanceof StandardApiError)) {
    return errors.generic;
  }
  switch (error.status) {
    case 403:
      return errors.forbidden;
    case 404:
      return errors.notFound;
    case 409:
      return error.fieldErrors.length > 0
        ? errors.conflict
        : errors.conflictGeneric;
    case 412:
      return errors.stale;
    case 422:
      return errors.validation;
    default:
      return errors.generic;
  }
}

/** Trace id of a failure the user can only report, shown beside its generic message. */
export function unexpectedTraceId(error: unknown): string | undefined {
  if (
    error instanceof StandardApiError &&
    standardErrorMessage(error) === errors.generic
  ) {
    return error.traceId;
  }
  return undefined;
}
