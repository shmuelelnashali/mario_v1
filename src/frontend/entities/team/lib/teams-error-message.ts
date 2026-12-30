import { TeamsApiError } from "../api/teams-api-error";
import { copy } from "@/shared/copy";

/** User-facing message for a failed teams-admin request. */
export function teamsErrorMessage(error: unknown): string {
  if (!(error instanceof TeamsApiError)) {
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
