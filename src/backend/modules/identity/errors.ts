import "server-only";

import { DomainError } from "@/core/errors";

export class InvalidCredentialsError extends DomainError {
  constructor(detail = "Invalid email or password") {
    super("invalid_credentials", detail, {
      status: 401,
      title: "Unauthorized",
      type: "https://mario.local/problems/invalid-credentials",
    });
    this.name = "InvalidCredentialsError";
  }
}

export class SessionExpiredError extends DomainError {
  constructor(detail = "Session expired or revoked") {
    super("session_expired", detail, {
      status: 401,
      title: "Unauthorized",
      type: "https://mario.local/problems/session-expired",
    });
    this.name = "SessionExpiredError";
  }
}

export class RefreshReuseDetectedError extends DomainError {
  constructor(detail = "Refresh token reuse detected") {
    super("refresh_reuse_detected", detail, {
      status: 401,
      title: "Unauthorized",
      type: "https://mario.local/problems/refresh-reuse-detected",
    });
    this.name = "RefreshReuseDetectedError";
  }
}
