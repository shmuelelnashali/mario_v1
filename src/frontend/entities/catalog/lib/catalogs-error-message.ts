import { CatalogsApiError } from "../api/catalogs-api-error";
import { copy } from "@/shared/copy";

/** User-facing message for a failed catalogs request (no field mapping). */
export function catalogsErrorMessage(error: unknown): string {
  if (!(error instanceof CatalogsApiError)) {
    return copy.catalogs.errors.generic;
  }
  switch (error.status) {
    case 403:
      return copy.catalogs.errors.forbidden;
    case 404:
      return copy.catalogs.errors.notFound;
    case 409:
      return copy.catalogs.errors.conflict;
    case 412:
      return copy.catalogs.errors.stale;
    case 422:
      return copy.catalogs.errors.validation;
    default:
      return copy.catalogs.errors.generic;
  }
}
