import { UsersApiError } from "../api/users-api-error";
import { copy } from "@/shared/copy";

/** User-facing message for a failed users-admin request. */
export function usersErrorMessage(error: unknown): string {
  if (!(error instanceof UsersApiError)) {
    return copy.adminUsers.errors.generic;
  }
  switch (error.status) {
    case 403:
      return copy.adminUsers.errors.forbidden;
    case 404:
      return copy.adminUsers.errors.notFound;
    case 409:
      return copy.adminUsers.errors.conflict;
    case 422:
      return copy.adminUsers.errors.validation;
    default:
      return copy.adminUsers.errors.generic;
  }
}
