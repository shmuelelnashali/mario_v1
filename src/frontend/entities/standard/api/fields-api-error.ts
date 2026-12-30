import {
  ApiProblemError,
  problemErrorInit,
  type ApiFieldError,
} from "@/shared/api";

export type FieldsFieldError = ApiFieldError;

/** Problem Details failure from `/api/field-definitions…`. */
export class FieldsApiError extends ApiProblemError {
  constructor(input: ConstructorParameters<typeof ApiProblemError>[0]) {
    super(input);
    this.name = "FieldsApiError";
  }
}

/** Map a hey-api `{ error, response }` failure onto `FieldsApiError`. */
export function toFieldsApiErrorFromResult(result: {
  error: unknown;
  response: Response;
}): FieldsApiError {
  return new FieldsApiError(
    problemErrorInit(result.response.status, result.error),
  );
}
