import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { fieldsErrorMessage } from "./fields-error-message";
import { applyProblemToForm } from "@/shared/api";
import { copy } from "@/shared/copy";

type ApplyFieldsErrorInput<T extends FieldValues> = {
  error: unknown;
  setError: UseFormSetError<T>;
  fieldMap: Readonly<Record<string, Path<T>>>;
  /** Form field that carries a duplicate-key 409 (the server names it as `key`). */
  conflictField: Path<T>;
};

/**
 * Maps a failed field-definitions request onto form fields (409 / 422) and
 * returns a form-level alert message, or null when a field shows it.
 */
export function applyFieldsError<T extends FieldValues>(
  input: ApplyFieldsErrorInput<T>,
): string | null {
  return applyProblemToForm({
    ...input,
    // A 409 without a field path is a state conflict (e.g. invalid transition), not a taken key.
    isUnnamedConflictOnField: false,
    messages: {
      conflict: copy.standard.library.errors.conflict,
      conflictGeneric: copy.standard.library.errors.conflictGeneric,
      validation: copy.standard.library.errors.validation,
      fallback: fieldsErrorMessage,
    },
  });
}
