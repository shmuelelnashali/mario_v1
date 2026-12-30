import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { usersErrorMessage } from "./users-error-message";
import { applyProblemToForm } from "@/shared/api";
import { copy } from "@/shared/copy";

type ApplyUsersErrorInput<T extends FieldValues> = {
  error: unknown;
  setError: UseFormSetError<T>;
  fieldMap: Readonly<Record<string, Path<T>>>;
  conflictField: Path<T>;
};

/** Maps a failed users-admin request onto form fields and a form-level message. */
export function applyUsersError<T extends FieldValues>(
  input: ApplyUsersErrorInput<T>,
): string | null {
  return applyProblemToForm({
    ...input,
    isUnnamedConflictOnField: true,
    messages: {
      conflict: copy.adminUsers.errors.conflict,
      conflictGeneric: copy.adminUsers.errors.conflict,
      validation: copy.adminUsers.errors.validation,
      fallback: usersErrorMessage,
    },
  });
}
