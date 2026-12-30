import "server-only";

export type ProblemStatus = 400 | 401 | 403 | 404 | 409 | 412 | 422 | 429 | 503;

export type DomainErrorOptions = {
  status?: ProblemStatus;
  title?: string;
  type?: string;
  exposeDetail?: boolean;
};

function titleFromCode(code: string): string {
  return code
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export class DomainError extends Error {
  readonly code: string;
  readonly status: ProblemStatus;
  readonly title: string;
  readonly type?: string;
  readonly exposeDetail: boolean;

  constructor(code: string, message: string, options: DomainErrorOptions = {}) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.status = options.status ?? 400;
    this.title = options.title ?? titleFromCode(code);
    this.type = options.type;
    this.exposeDetail = options.exposeDetail ?? true;
  }
}

export class UnauthorizedError extends DomainError {
  constructor(detail = "Authentication required") {
    super("unauthorized", detail, {
      status: 401,
      title: "Unauthorized",
    });
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends DomainError {
  constructor(detail = "Forbidden") {
    super("forbidden", detail, { status: 403, title: "Forbidden" });
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends DomainError {
  constructor(detail = "Not found") {
    super("not_found", detail, { status: 404, title: "Not Found" });
    this.name = "NotFoundError";
  }
}

export class ConflictError extends DomainError {
  /** Optional pointer to the conflicting input (e.g. a duplicate `key`). */
  readonly fieldErrors?: ReadonlyArray<{ path: string; message: string }>;

  constructor(
    detail = "Conflict",
    fieldErrors?: ReadonlyArray<{ path: string; message: string }>,
  ) {
    super("conflict", detail, { status: 409, title: "Conflict" });
    this.name = "ConflictError";
    this.fieldErrors = fieldErrors;
  }
}

export class PreconditionFailedError extends DomainError {
  constructor(detail = "Precondition failed") {
    super("precondition_failed", detail, {
      status: 412,
      title: "Precondition Failed",
    });
    this.name = "PreconditionFailedError";
  }
}

export class ValidationError extends DomainError {
  readonly fieldErrors?: ReadonlyArray<{
    path: string;
    message: string;
  }>;

  constructor(
    detail = "Validation failed",
    fieldErrors?: ReadonlyArray<{ path: string; message: string }>,
  ) {
    super("validation_failed", detail, {
      status: 422,
      title: "Unprocessable Entity",
    });
    this.name = "ValidationError";
    this.fieldErrors = fieldErrors;
  }
}

export class RateLimitError extends DomainError {
  readonly retryAfterSeconds: number;
  readonly limit: number;
  readonly remaining: number;

  constructor(input: {
    detail?: string;
    retryAfterSeconds: number;
    limit: number;
    remaining: number;
  }) {
    super("rate_limited", input.detail ?? "Too many requests", {
      status: 429,
      title: "Too Many Requests",
    });
    this.name = "RateLimitError";
    this.retryAfterSeconds = input.retryAfterSeconds;
    this.limit = input.limit;
    this.remaining = input.remaining;
  }
}
