import {
  ApiProblemError,
  problemErrorInit,
  type ApiFieldError,
} from "@/shared/api";

export type TeamsFieldError = ApiFieldError;

/** Problem Details failure from `/api/teams…`. */
export class TeamsApiError extends ApiProblemError {
  constructor(input: ConstructorParameters<typeof ApiProblemError>[0]) {
    super(input);
    this.name = "TeamsApiError";
  }
}

/** Map a hey-api `{ error, response }` failure onto `TeamsApiError`. */
export function toTeamsApiErrorFromResult(result: {
  error: unknown;
  response: Response;
}): TeamsApiError {
  return new TeamsApiError(
    problemErrorInit(result.response.status, result.error),
  );
}
