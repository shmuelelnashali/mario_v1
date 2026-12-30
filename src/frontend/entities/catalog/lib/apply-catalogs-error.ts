import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { catalogsErrorMessage } from "./catalogs-error-message";
import { applyProblemToForm } from "@/shared/api";
import { copy } from "@/shared/copy";

type ApplyCatalogsErrorInput<T extends FieldValues> = {
  error: unknown;
  setError: UseFormSetError<T>;
  /** API error path -> form field. */
  fieldMap: Readonly<Record<string, Path<T>>>;
  /** Field that carries a 409 (duplicate name). */
  conflictField: Path<T>;
};

/**
 * Maps a failed catalogs request onto form fields (409 / 422) and returns the
 * message to show as a form-level alert, or null when a field shows it.
 */
export function applyCatalogsError<T extends FieldValues>(
  input: ApplyCatalogsErrorInput<T>,
): string | null {
  return applyProblemToForm({
    ...input,
    // Catalog endpoints have a single unique input (name), so an unnamed 409 is the name.
    isUnnamedConflictOnField: true,
    messages: {
      conflict: copy.catalogs.errors.conflict,
      conflictGeneric: copy.catalogs.errors.conflict,
      validation: copy.catalogs.errors.validation,
      fallback: catalogsErrorMessage,
    },
  });
}
