import { FieldsApiError } from "../api/fields-api-error";
import { copy } from "@/shared/copy";

/** User-facing message for a failed field-definitions request (always from `shared/copy`). */
export function fieldsErrorMessage(error: unknown): string {
  if (!(error instanceof FieldsApiError)) {
    return copy.standard.library.errors.generic;
  }
  switch (error.status) {
    case 404:
      return copy.standard.library.errors.notFound;
    case 403:
      return copy.standard.library.errors.forbidden;
    case 412:
      return copy.standard.library.errors.stale;
    case 409:
      return error.fieldErrors.some((fieldError) => fieldError.path === "key")
        ? copy.standard.library.errors.conflict
        : copy.standard.library.errors.conflictGeneric;
    case 422:
      return copy.standard.library.errors.validation;
    default:
      return copy.standard.library.errors.generic;
  }
}
