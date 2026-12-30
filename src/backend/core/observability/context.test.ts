import { describe, expect, it } from "vitest";

import {
  bindRequestUser,
  createRequestContext,
  getRequestContext,
  getTraceId,
  runWithRequestContext,
  withRequestContext,
} from "./context";

describe("request context", () => {
  it("prefers a valid incoming x-trace-id", () => {
    const request = new Request("http://localhost/api/health", {
      headers: { "x-trace-id": "trace-abc-12345" },
    });
    const ctx = createRequestContext(request);
    expect(ctx.trace_id).toBe("trace-abc-12345");
    expect(ctx.method).toBe("GET");
    expect(ctx.path).toBe("/api/health");
  });

  it("rejects unsafe incoming trace ids", () => {
    const request = new Request("http://localhost/api/health", {
      headers: { "x-trace-id": "bad id with spaces" },
    });
    const ctx = createRequestContext(request);
    expect(ctx.trace_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it("isolates parallel withRequestContext runs", async () => {
    const left = new Request("http://localhost/a", {
      headers: { "x-trace-id": "left-trace-01" },
    });
    const right = new Request("http://localhost/b", {
      headers: { "x-trace-id": "right-trace-01" },
    });

    const [leftId, rightId] = await Promise.all([
      withRequestContext(left, async () => {
        await new Promise((r) => setTimeout(r, 20));
        return Response.json({ id: getTraceId() });
      }).then(async (res) => {
        expect(res.headers.get("x-trace-id")).toBe("left-trace-01");
        return (await res.json()) as { id: string };
      }),
      withRequestContext(right, async () => {
        await new Promise((r) => setTimeout(r, 5));
        return Response.json({ id: getTraceId() });
      }).then(async (res) => {
        expect(res.headers.get("x-trace-id")).toBe("right-trace-01");
        return (await res.json()) as { id: string };
      }),
    ]);

    expect(leftId.id).toBe("left-trace-01");
    expect(rightId.id).toBe("right-trace-01");
  });

  it("bindRequestUser mutates the active context", async () => {
    await runWithRequestContext(
      { trace_id: "bind-user-01", method: "GET", path: "/x" },
      () => {
        bindRequestUser("USR_1");
        expect(getRequestContext()?.user_id).toBe("USR_1");
      },
    );
  });
});
