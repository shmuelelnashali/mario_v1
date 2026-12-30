import { describe, expect, it } from "vitest";

import { NotFoundError } from "../errors";
import { getTraceId } from "../observability/context";
import { jsonResponse, routeHandler } from "./handler";

describe("routeHandler", () => {
  it("returns JSON success inside request context", async () => {
    const request = new Request("http://localhost/api/x", {
      headers: { "x-trace-id": "handler-trace-1" },
    });
    const response = await routeHandler(request, () => {
      expect(getTraceId()).toBe("handler-trace-1");
      return jsonResponse({ ok: true });
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("x-trace-id")).toBe("handler-trace-1");
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it("maps thrown DomainError to Problem Details", async () => {
    const request = new Request("http://localhost/api/x", {
      headers: { "x-trace-id": "handler-trace-2" },
    });
    const response = await routeHandler(request, () => {
      throw new NotFoundError("gone");
    });
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain(
      "application/problem+json",
    );
    const body = (await response.json()) as {
      trace_id?: string;
      detail?: string;
    };
    expect(body.trace_id).toBe("handler-trace-2");
    expect(body.detail).toBe("gone");
  });
});
