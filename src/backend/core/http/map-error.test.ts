import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ConflictError, NotFoundError, RateLimitError } from "../errors";
import { runWithRequestContext } from "../observability/context";
import { toProblemDetails, toProblemResponse } from "./map-error";

describe("toProblemDetails", () => {
  it("maps DomainError with trace_id from ALS", async () => {
    await runWithRequestContext(
      { trace_id: "map-err-trace-1", method: "GET", path: "/x" },
      () => {
        const problem = toProblemDetails(new NotFoundError("missing"));
        expect(problem).toMatchObject({
          status: 404,
          title: "Not Found",
          detail: "missing",
          trace_id: "map-err-trace-1",
          type: "https://mario.local/problems/not-found",
        });
      },
    );
  });

  it("maps ConflictError to 409 and exposes the conflicting field path", () => {
    const problem = toProblemDetails(
      new ConflictError("Field key already exists", [
        { path: "key", message: "Already exists" },
      ]),
    );
    expect(problem).toMatchObject({
      status: 409,
      errors: [{ path: "key", message: "Already exists" }],
    });
    expect(toProblemDetails(new ConflictError("plain")).errors).toBeUndefined();
  });

  it("maps ZodError to 422 with field errors", () => {
    const parsed = z.object({ email: z.string().email() }).safeParse({
      email: "nope",
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) {
      return;
    }
    const problem = toProblemDetails(parsed.error);
    expect(problem.status).toBe(422);
    expect(problem.errors?.[0]?.path).toBe("email");
  });

  it("maps unknown errors to 500 without leaking stack", async () => {
    await runWithRequestContext(
      { trace_id: "boom-trace-99", method: "GET", path: "/x" },
      () => {
        const problem = toProblemDetails(new Error("secret stack stuff"));
        expect(problem.status).toBe(500);
        expect(problem.trace_id).toBe("boom-trace-99");
        expect(problem.detail).toBeUndefined();
        expect(JSON.stringify(problem)).not.toContain("secret stack");
      },
    );
  });

  it("adds rate limit headers on RateLimitError", () => {
    const response = toProblemResponse(
      new RateLimitError({
        retryAfterSeconds: 30,
        limit: 10,
        remaining: 0,
      }),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("30");
    expect(response.headers.get("x-ratelimit-limit")).toBe("10");
    expect(response.headers.get("x-ratelimit-remaining")).toBe("0");
  });
});
