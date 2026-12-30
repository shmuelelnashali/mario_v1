import { describe, expect, it } from "vitest";

import { StandardApiError } from "../api/standard-api-error";
import { unexpectedTraceId } from "./standard-error-message";

function failure(status: number) {
  return new StandardApiError({
    status,
    message: "Failed",
    traceId: "trace-1",
  });
}

describe("unexpectedTraceId", () => {
  it("returns the trace id of an unexpected failure", () => {
    expect(unexpectedTraceId(failure(500))).toBe("trace-1");
  });

  it("omits the trace id of a failure with its own message", () => {
    expect(unexpectedTraceId(failure(403))).toBeUndefined();
  });

  it("omits the trace id when there is no API failure", () => {
    expect(unexpectedTraceId(new Error("offline"))).toBeUndefined();
  });
});
