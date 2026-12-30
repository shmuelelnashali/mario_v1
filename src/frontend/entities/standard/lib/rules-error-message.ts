import { StandardApiError } from "../api/standard-api-error";
import { copy } from "@/shared/copy";

const errors = copy.rules.errors;

/** User-facing message for a failed rules-library / rule-link request. */
export function rulesErrorMessage(error: unknown): string {
  if (!(error instanceof StandardApiError)) {
    return errors.generic;
  }
  switch (error.status) {
    case 403:
      return errors.forbidden;
    case 404:
      return errors.notFound;
    case 409:
      return errors.conflict;
    case 412:
      return errors.stale;
    case 422:
      return errors.validation;
    default:
      return errors.generic;
  }
}
