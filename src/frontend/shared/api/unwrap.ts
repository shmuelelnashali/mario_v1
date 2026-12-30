import type { ApiProblemError } from "./problem";

type SdkResult<T> = {
  data?: T;
  error?: unknown;
  response: Response;
};

/** Unwrap a hey-api result: parse `data` with the generated Zod, or throw the mapped error. */
export function unwrapResult<T>(
  result: SdkResult<T>,
  parse: (data: unknown) => T,
  toError: (result: { error: unknown; response: Response }) => ApiProblemError,
): T {
  if (result.error || result.data === undefined) {
    throw toError({ error: result.error, response: result.response });
  }
  return parse(result.data);
}

/** Optimistic-concurrency header sent with every PATCH / DELETE of a versioned row. */
export function ifMatchHeaders(rowVersion: number): { "If-Match": string } {
  return { "If-Match": String(rowVersion) };
}
