import { describe, expect, it } from "vitest";

import { ApiProblemError, problemErrorInit, problemTraceId } from "./problem";

describe("problemTraceId", () => {
  it("reads the trace id of a problem error only", () => {
    const error = new ApiProblemError(problemErrorInit(500, { trace_id: "t" }));
    expect(problemTraceId(error)).toBe("t");
    expect(problemTraceId(new Error("x"))).toBeUndefined();
  });
});

describe("problemErrorInit", () => {
  it("reads detail, trace id and field errors from a Problem Details body", () => {
    expect(
      problemErrorInit(409, {
        detail: "Taken",
        trace_id: "t-1",
        errors: [{ path: "key", message: "Already exists" }],
      }),
    ).toEqual({
      status: 409,
      message: "Taken",
      traceId: "t-1",
      fieldErrors: [{ path: "key", message: "Already exists" }],
    });
  });

  it("falls back to the status for an empty or malformed body", () => {
    expect(problemErrorInit(500, null).message).toBe(
      "Request failed with status 500",
    );
    expect(
      new ApiProblemError(problemErrorInit(502, "oops")).fieldErrors,
    ).toEqual([]);
  });
});
