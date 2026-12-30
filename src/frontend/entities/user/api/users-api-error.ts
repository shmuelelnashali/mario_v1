import {
  ApiProblemError,
  problemErrorInit,
  type ApiFieldError,
} from "@/shared/api";

export type UsersFieldError = ApiFieldError;

/** Problem Details failure from `/api/users…`. */
export class UsersApiError extends ApiProblemError {
  constructor(input: ConstructorParameters<typeof ApiProblemError>[0]) {
    super(input);
    this.name = "UsersApiError";
  }
}

/** Map a hey-api `{ error, response }` failure onto `UsersApiError`. */
export function toUsersApiErrorFromResult(result: {
  error: unknown;
  response: Response;
}): UsersApiError {
  return new UsersApiError(
    problemErrorInit(result.response.status, result.error),
  );
}
