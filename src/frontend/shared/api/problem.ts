import { z } from "zod";

export type ApiFieldError = { path: string; message: string };

/** Problem Details failure (RFC 9457 shape) from any `/api/...` call. */
export class ApiProblemError extends Error {
  readonly status: number;
  readonly fieldErrors: ApiFieldError[];
  readonly traceId: string | undefined;

  constructor(input: {
    status: number;
    message: string;
    fieldErrors?: ApiFieldError[];
    traceId?: string;
  }) {
    super(input.message);
    this.name = "ApiProblemError";
    this.status = input.status;
    this.fieldErrors = input.fieldErrors ?? [];
    this.traceId = input.traceId;
  }
}

export function problemTraceId(error: unknown): string | undefined {
  return error instanceof ApiProblemError ? error.traceId : undefined;
}

const problemSchema = z.object({
  detail: z.string().optional(),
  trace_id: z.string().optional(),
  errors: z
    .array(z.object({ path: z.string(), message: z.string() }))
    .optional(),
});

/** Constructor input for an error built from a failed response body. */
export function problemErrorInit(
  status: number,
  body: unknown,
): ConstructorParameters<typeof ApiProblemError>[0] {
  const parsed = problemSchema.safeParse(body);
  const problem = parsed.success ? parsed.data : undefined;
  return {
    status,
    message: problem?.detail ?? `Request failed with status ${status}`,
    fieldErrors: problem?.errors,
    traceId: problem?.trace_id,
  };
}
