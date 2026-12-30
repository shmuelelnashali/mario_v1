import {
  ApiProblemError,
  problemErrorInit,
  type ApiFieldError,
} from "@/shared/api";

export type CatalogsFieldError = ApiFieldError;

/** Problem Details failure from `/api/catalogs…`. */
export class CatalogsApiError extends ApiProblemError {
  constructor(input: ConstructorParameters<typeof ApiProblemError>[0]) {
    super(input);
    this.name = "CatalogsApiError";
  }
}

/** Map a hey-api `{ error, response }` failure onto `CatalogsApiError`. */
export function toCatalogsApiErrorFromResult(result: {
  error: unknown;
  response: Response;
}): CatalogsApiError {
  return new CatalogsApiError(
    problemErrorInit(result.response.status, result.error),
  );
}
