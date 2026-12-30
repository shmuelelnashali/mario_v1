import "server-only";

import { ZodError } from "zod";

import {
  ConflictError,
  DomainError,
  RateLimitError,
  ValidationError,
} from "../errors";
import { getTraceId } from "../observability/context";
import { logger } from "../observability/logger";
import {
  problemResponse,
  problemTypeFor,
  type ProblemDetails,
} from "./problems";

function zodFieldErrors(
  error: ZodError,
): Array<{ path: string; message: string }> {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join(".") : "(root)",
    message: issue.message,
  }));
}

function withTrace(
  problem: ProblemDetails,
  traceId: string | undefined,
): ProblemDetails {
  return traceId ? { ...problem, trace_id: traceId } : problem;
}

function fromDomainError(
  error: DomainError,
  traceId: string | undefined,
): ProblemDetails {
  const base: ProblemDetails = {
    type: error.type ?? problemTypeFor(error.code),
    title: error.title,
    status: error.status,
  };
  if (error.exposeDetail) {
    base.detail = error.message;
  }
  if (
    (error instanceof ValidationError || error instanceof ConflictError) &&
    error.fieldErrors
  ) {
    base.errors = [...error.fieldErrors];
  }
  return withTrace(base, traceId);
}

function fromZodError(
  error: ZodError,
  traceId: string | undefined,
): ProblemDetails {
  return withTrace(
    {
      type: problemTypeFor("validation_failed"),
      title: "Unprocessable Entity",
      status: 422,
      detail: "Validation failed",
      errors: zodFieldErrors(error),
    },
    traceId,
  );
}

function fromUnknown(
  error: unknown,
  traceId: string | undefined,
): ProblemDetails {
  logger.error(
    {
      err:
        error instanceof Error
          ? { name: error.name, message: error.message, stack: error.stack }
          : { message: String(error) },
    },
    "Unhandled error",
  );

  return withTrace(
    {
      type: problemTypeFor("internal_error"),
      title: "Internal Server Error",
      status: 500,
    },
    traceId,
  );
}

export function toProblemDetails(error: unknown): ProblemDetails {
  const traceId = getTraceId();

  if (error instanceof DomainError) {
    return fromDomainError(error, traceId);
  }
  if (error instanceof ZodError) {
    return fromZodError(error, traceId);
  }
  return fromUnknown(error, traceId);
}

export function toProblemResponse(error: unknown): Response {
  const problem = toProblemDetails(error);
  const headers: Record<string, string> = {};

  if (error instanceof RateLimitError) {
    headers["retry-after"] = String(error.retryAfterSeconds);
    headers["x-ratelimit-limit"] = String(error.limit);
    headers["x-ratelimit-remaining"] = String(error.remaining);
  }

  return problemResponse(
    problem,
    Object.keys(headers).length > 0 ? { headers } : undefined,
  );
}
