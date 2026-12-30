import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { standardErrorMessage } from "./standard-error-message";
import { applyProblemToForm } from "@/shared/api";
import { copy } from "@/shared/copy";

type ApplyStandardErrorInput<T extends FieldValues> = {
  error: unknown;
  setError: UseFormSetError<T>;
  /** API error path -> form field. */
  fieldMap: Readonly<Record<string, Path<T>>>;
  /** Field that carries a duplicate 409 (e.g. the value `code`). */
  conflictField: Path<T>;
};

/** Maps a failed editor request onto form fields; returns the alert text or null. */
export function applyStandardError<T extends FieldValues>(
  input: ApplyStandardErrorInput<T>,
): string | null {
  const errors = copy.standard.editor.errors;
  return applyProblemToForm({
    ...input,
    // A 409 naming no field is a state conflict (e.g. a catalog with datasets), never a duplicate input.
    isUnnamedConflictOnField: false,
    messages: {
      conflict: errors.conflict,
      conflictGeneric: errors.conflictGeneric,
      validation: errors.validation,
      fallback: standardErrorMessage,
    },
  });
}
