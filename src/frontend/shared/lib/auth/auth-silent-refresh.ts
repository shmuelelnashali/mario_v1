/**
 * Proxy/browser-adjacent silent refresh: one in-flight attempt per refresh token.
 * Not an authorization boundary — DAL still verifies the access token.
 */

import { createHash } from "node:crypto";

export type SilentRefreshResult =
  | { kind: "refreshed"; setCookies: readonly string[] }
  | { kind: "rejected" }
  | { kind: "unavailable" };

const refreshFlights = new Map<string, Promise<SilentRefreshResult>>();

function flightKey(refreshToken: string): string {
  return createHash("sha256").update(refreshToken, "utf8").digest("hex");
}

function forwardProxyHeaders(source?: Headers): Headers {
  const headers = new Headers();
  if (!source) {
    return headers;
  }
  const forwardedFor = source.get("x-forwarded-for");
  if (forwardedFor) {
    headers.set("x-forwarded-for", forwardedFor);
  }
  const realIp = source.get("x-real-ip");
  if (realIp) {
    headers.set("x-real-ip", realIp);
  }
  return headers;
}

async function performSilentRefresh(input: {
  refreshUrl: string | URL;
  cookieHeader: string;
  requestHeaders?: Headers;
  fetchImpl: typeof fetch;
}): Promise<SilentRefreshResult> {
  const headers = forwardProxyHeaders(input.requestHeaders);
  headers.set("cookie", input.cookieHeader);

  let refreshResponse: Response;
  try {
    refreshResponse = await input.fetchImpl(input.refreshUrl, {
      method: "POST",
      headers,
      cache: "no-store",
    });
  } catch {
    return { kind: "unavailable" };
  }

  if (refreshResponse.status === 401 || refreshResponse.status === 403) {
    return { kind: "rejected" };
  }

  if (!refreshResponse.ok) {
    return { kind: "unavailable" };
  }

  if (typeof refreshResponse.headers.getSetCookie !== "function") {
    return { kind: "unavailable" };
  }

  const setCookies = refreshResponse.headers.getSetCookie();
  if (setCookies.length === 0) {
    return { kind: "unavailable" };
  }

  return { kind: "refreshed", setCookies };
}

/**
 * Refresh once per refresh-token hash; concurrent callers share the result.
 */
export function silentRefreshSession(input: {
  refreshToken: string;
  refreshUrl: string | URL;
  cookieHeader: string;
  requestHeaders?: Headers;
  fetchImpl?: typeof fetch;
}): Promise<SilentRefreshResult> {
  const key = flightKey(input.refreshToken);
  const existing = refreshFlights.get(key);
  if (existing) {
    return existing;
  }

  const fetchImpl = input.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const flight = performSilentRefresh({
    refreshUrl: input.refreshUrl,
    cookieHeader: input.cookieHeader,
    requestHeaders: input.requestHeaders,
    fetchImpl,
  }).finally(() => {
    refreshFlights.delete(key);
  });

  refreshFlights.set(key, flight);
  return flight;
}

/** Test helper — clears in-flight refresh coalescing. */
export function resetSilentRefreshFlights(): void {
  refreshFlights.clear();
}
