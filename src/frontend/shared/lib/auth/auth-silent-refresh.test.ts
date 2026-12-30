import { afterEach, describe, expect, it, vi } from "vitest";

import {
  resetSilentRefreshFlights,
  silentRefreshSession,
} from "./auth-silent-refresh";

afterEach(() => {
  resetSilentRefreshFlights();
});

describe("silentRefreshSession", () => {
  it("coalesces concurrent refreshes for the same token", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      await new Promise((resolve) => {
        setTimeout(resolve, 20);
      });
      return new Response(null, {
        status: 200,
        headers: {
          "set-cookie":
            "mario_access=a; Path=/; HttpOnly; Secure; SameSite=Strict",
        },
      });
    };

    const input = {
      refreshToken: "same-refresh-token",
      refreshUrl: "http://mario.invalid/api/auth/refresh",
      cookieHeader: "mario_refresh=same-refresh-token",
      fetchImpl,
    };

    const [first, second] = await Promise.all([
      silentRefreshSession(input),
      silentRefreshSession(input),
    ]);

    expect(calls).toBe(1);
    expect(first).toEqual(second);
    expect(first.kind).toBe("refreshed");
  });

  it("treats 401 as rejected and 429 as unavailable", async () => {
    const rejected = await silentRefreshSession({
      refreshToken: "dead",
      refreshUrl: "http://mario.invalid/api/auth/refresh",
      cookieHeader: "mario_refresh=dead",
      fetchImpl: () => Promise.resolve(new Response(null, { status: 401 })),
    });
    expect(rejected).toEqual({ kind: "rejected" });

    resetSilentRefreshFlights();

    const unavailable = await silentRefreshSession({
      refreshToken: "busy",
      refreshUrl: "http://mario.invalid/api/auth/refresh",
      cookieHeader: "mario_refresh=busy",
      fetchImpl: () => Promise.resolve(new Response(null, { status: 429 })),
    });
    expect(unavailable).toEqual({ kind: "unavailable" });
  });

  it("forwards proxy IP headers to the refresh call", async () => {
    const fetchImpl = vi.fn((_url: string | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("x-forwarded-for")).toBe("203.0.113.10");
      expect(headers.get("x-real-ip")).toBe("203.0.113.10");
      return Promise.resolve(new Response(null, { status: 401 }));
    }) as unknown as typeof fetch;

    const requestHeaders = new Headers({
      "x-forwarded-for": "203.0.113.10",
      "x-real-ip": "203.0.113.10",
    });

    await silentRefreshSession({
      refreshToken: "tok",
      refreshUrl: "http://mario.invalid/api/auth/refresh",
      cookieHeader: "mario_refresh=tok",
      requestHeaders,
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
