import { ApiProblemError, problemErrorInit } from "@/shared/api";

/** Problem Details failure from the standard-editor endpoints (versions, fields, values, nodes). */
export class StandardApiError extends ApiProblemError {
  constructor(input: ConstructorParameters<typeof ApiProblemError>[0]) {
    super(input);
    this.name = "StandardApiError";
  }
}

export function toStandardApiErrorFromResult(result: {
  error: unknown;
  response: Response;
}): StandardApiError {
  return new StandardApiError(
    problemErrorInit(result.response.status, result.error),
  );
}
