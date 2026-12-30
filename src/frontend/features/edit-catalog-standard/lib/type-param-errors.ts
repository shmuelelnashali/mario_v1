import { StandardApiError } from "@/entities/standard";
import { copy } from "@/shared/copy";

const PREFIX = "type_params.";

/**
 * `type_params.<name>` problems from the server, keyed by param name so the generic
 * form can show them under the right input. Anything else is left to the caller.
 */
export function typeParamErrors(error: unknown): Record<string, string> {
  if (!(error instanceof StandardApiError)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const fieldError of error.fieldErrors) {
    if (fieldError.path.startsWith(PREFIX)) {
      result[fieldError.path.slice(PREFIX.length)] =
        copy.standard.editor.errors.validation;
    }
  }
  return result;
}
