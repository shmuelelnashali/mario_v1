import { describe, expect, it } from "vitest";

import { decideAuthGate } from "./auth-gate";

function jwtWithExp(expSeconds: number): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "none", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ exp: expSeconds })).toString(
    "base64url",
  );
  return `${header}.${payload}.sig`;
}

describe("decideAuthGate", () => {
  const nowMs = 1_700_000_000_000;
  const fresh = jwtWithExp(1_700_001_000);
  const expired = jwtWithExp(1_699_999_000);

  it("sends unauthenticated users on protected routes to login", () => {
    expect(
      decideAuthGate({
        pathname: "/",
        access: undefined,
        refresh: undefined,
        nowMs,
      }),
    ).toBe("login");
  });

  it("allows login page without bouncing on cookie presence alone", () => {
    expect(
      decideAuthGate({
        pathname: "/login",
        access: fresh,
        refresh: "refresh",
        nowMs,
      }),
    ).toBe("allow");
    expect(
      decideAuthGate({
        pathname: "/login",
        access: expired,
        refresh: undefined,
        nowMs,
      }),
    ).toBe("allow");
  });

  it("attempts refresh when access is missing or expired but refresh exists", () => {
    expect(
      decideAuthGate({
        pathname: "/docs/api",
        access: undefined,
        refresh: "refresh",
        nowMs,
      }),
    ).toBe("attempt_refresh");
    expect(
      decideAuthGate({
        pathname: "/",
        access: expired,
        refresh: "refresh",
        nowMs,
      }),
    ).toBe("attempt_refresh");
    expect(
      decideAuthGate({
        pathname: "/login",
        access: expired,
        refresh: "refresh",
        nowMs,
      }),
    ).toBe("attempt_refresh");
  });

  it("allows protected routes with a non-expired access token", () => {
    expect(
      decideAuthGate({
        pathname: "/",
        access: fresh,
        refresh: undefined,
        nowMs,
      }),
    ).toBe("allow");
  });
});
