import { describe, expect, it } from "vitest";

import {
  DomainError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
  RateLimitError,
  UnauthorizedError,
  ValidationError,
} from "./errors";

describe("DomainError", () => {
  it("stores a stable error code and defaults", () => {
    const error = new DomainError("example_code", "boom");
    expect(error.code).toBe("example_code");
    expect(error.message).toBe("boom");
    expect(error.name).toBe("DomainError");
    expect(error.status).toBe(400);
    expect(error.title).toBe("Example Code");
    expect(error.exposeDetail).toBe(true);
  });

  it("exposes typed HTTP subclasses", () => {
    expect(new UnauthorizedError().status).toBe(401);
    expect(new ForbiddenError().status).toBe(403);
    expect(new NotFoundError().status).toBe(404);
    expect(new PreconditionFailedError().status).toBe(412);
    expect(new ValidationError().status).toBe(422);
    expect(
      new RateLimitError({
        retryAfterSeconds: 10,
        limit: 5,
        remaining: 0,
      }).status,
    ).toBe(429);
  });
});
