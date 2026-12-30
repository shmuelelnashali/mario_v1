import { afterEach, describe, expect, it, vi } from "vitest";

import { createSessionFetch, resetSessionFetchState } from "./session-fetch";

afterEach(() => {
  resetSessionFetchState();
  vi.unstubAllGlobals();
});

describe("createSessionFetch", () => {
  it("retries once after a successful refresh on 401", async () => {
    const baseFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );

    const sessionFetch = createSessionFetch(baseFetch);
    const response = await sessionFetch("/api/users");

    expect(response.status).toBe(200);
    expect(baseFetch).toHaveBeenCalledTimes(3);
    const refreshInput = baseFetch.mock.calls[1]?.[0];
    const refreshUrl =
      typeof refreshInput === "string"
        ? refreshInput
        : refreshInput instanceof URL
          ? refreshInput.href
          : refreshInput instanceof Request
            ? refreshInput.url
            : "";
    expect(refreshUrl).toContain("/api/auth/refresh");
  });

  it("does not refresh loops on login/refresh 401", async () => {
    const baseFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));

    const sessionFetch = createSessionFetch(baseFetch);
    const response = await sessionFetch("/api/auth/login", { method: "POST" });

    expect(response.status).toBe(401);
    expect(baseFetch).toHaveBeenCalledTimes(1);
  });

  it("coalesces concurrent refreshes", async () => {
    let refreshCalls = 0;
    const baseFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("/api/auth/refresh")) {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return new Response(null, { status: 200 });
      }
      if (refreshCalls === 0) {
        return new Response(null, { status: 401 });
      }
      return new Response(null, { status: 200 });
    });

    const sessionFetch = createSessionFetch(baseFetch);
    const [a, b] = await Promise.all([
      sessionFetch("/api/users"),
      sessionFetch("/api/teams"),
    ]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(refreshCalls).toBe(1);
  });

  it("redirects to login when refresh fails", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", {
      location: {
        pathname: "/docs/api",
        search: "",
        assign,
      },
    });

    const baseFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));

    const sessionFetch = createSessionFetch(baseFetch);
    const response = await sessionFetch("/api/users");

    expect(response.status).toBe(401);
    expect(assign).toHaveBeenCalledWith(
      `/login?next=${encodeURIComponent("/docs/api")}`,
    );
  });
});
