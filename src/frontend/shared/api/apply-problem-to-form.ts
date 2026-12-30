import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { ApiProblemError } from "./problem";

export type ProblemFormMessages = {
  /** 409 on the conflicting field (duplicate name / key). */
  conflict: string;
  /** 409 that is not about a mapped field. */
  conflictGeneric: string;
  validation: string;
  /** Any other failure (also used for non-API errors). */
  fallback: (error: unknown) => string;
};

type ApplyProblemInput<T extends FieldValues> = {
  error: unknown;
  setError: UseFormSetError<T>;
  /** API error path -> form field. */
  fieldMap: Readonly<Record<string, Path<T>>>;
  /** Field that carries a 409. */
  conflictField: Path<T>;
  /**
   * When a 409 names no field: true puts the conflict message on `conflictField`
   * (the endpoint has a single unique input); false returns it as a form-level alert.
   */
  isUnnamedConflictOnField: boolean;
  messages: ProblemFormMessages;
};

function setMappedErrors<T extends FieldValues>(
  input: ApplyProblemInput<T> & { error: ApiProblemError },
  messageFor: (field: Path<T>) => string,
): boolean {
  let hasFieldError = false;
  for (const fieldError of input.error.fieldErrors) {
    const field = input.fieldMap[fieldError.path];
    if (field) {
      input.setError(field, { message: messageFor(field) });
      hasFieldError = true;
    }
  }
  return hasFieldError;
}

function applyConflict<T extends FieldValues>(
  input: ApplyProblemInput<T> & { error: ApiProblemError },
): string | null {
  const { conflictField, messages } = input;
  const hasFieldError = setMappedErrors(input, (field) =>
    field === conflictField ? messages.conflict : messages.conflictGeneric,
  );
  if (hasFieldError) {
    return null;
  }
  if (input.isUnnamedConflictOnField) {
    input.setError(conflictField, { message: messages.conflict });
    return null;
  }
  return messages.conflictGeneric;
}

/**
 * Maps a failed request onto form fields (409 / 422) and returns the message
 * for a form-level alert, or null when a field already shows it.
 */
export function applyProblemToForm<T extends FieldValues>(
  input: ApplyProblemInput<T>,
): string | null {
  const { error, messages } = input;
  if (!(error instanceof ApiProblemError)) {
    return messages.fallback(error);
  }
  if (error.status === 409) {
    return applyConflict({ ...input, error });
  }
  if (error.status === 422) {
    const hasFieldError = setMappedErrors(
      { ...input, error },
      () => messages.validation,
    );
    return hasFieldError ? null : messages.validation;
  }
  return messages.fallback(error);
}
