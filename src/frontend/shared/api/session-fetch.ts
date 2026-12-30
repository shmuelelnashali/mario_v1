/**
 * Browser fetch wrapper: always sends cookies; on 401 refreshes once and retries.
 * Not an authorization boundary — DAL/API remain authoritative.
 */

import { isLoginPath } from "@/shared/lib/auth/auth-gate";
import { loginHref } from "@/shared/lib/login-href";

const REFRESH_URL = "/api/auth/refresh";
const LOGIN_URL = "/api/auth/login";

let refreshInFlight: Promise<boolean> | null = null;

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return input.url;
}

function isAuthBootstrapUrl(url: string): boolean {
  try {
    const path = new URL(url, "http://mario.invalid").pathname;
    return path === REFRESH_URL || path === LOGIN_URL;
  } catch {
    return url.includes(REFRESH_URL) || url.includes(LOGIN_URL);
  }
}

async function refreshSession(baseFetch: typeof fetch): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = baseFetch(REFRESH_URL, {
      method: "POST",
      credentials: "include",
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

function redirectToLogin(): void {
  if (typeof window === "undefined") {
    return;
  }
  const { pathname, search } = window.location;
  if (isLoginPath(pathname)) {
    return;
  }
  window.location.assign(loginHref(`${pathname}${search}`));
}

function withCredentials(
  init?: RequestInit,
): RequestInit & { credentials: RequestCredentials } {
  return {
    ...init,
    credentials: "include",
  };
}

/**
 * Creates a fetch that attaches credentials and performs a single coordinated refresh on 401.
 */
export function createSessionFetch(
  baseFetch: typeof fetch = globalThis.fetch.bind(globalThis),
): typeof fetch {
  return async (input, init) => {
    const url = requestUrl(input);

    if (input instanceof Request) {
      const request = new Request(input, withCredentials(init));
      const retryRequest = request.clone();
      const first = await baseFetch(request);
      if (first.status !== 401 || isAuthBootstrapUrl(url)) {
        return first;
      }
      const hasRefreshed = await refreshSession(baseFetch);
      if (!hasRefreshed) {
        redirectToLogin();
        return first;
      }
      return baseFetch(retryRequest);
    }

    const firstInit = withCredentials(init);
    const first = await baseFetch(input, firstInit);
    if (first.status !== 401 || isAuthBootstrapUrl(url)) {
      return first;
    }

    const hasRefreshed = await refreshSession(baseFetch);
    if (!hasRefreshed) {
      redirectToLogin();
      return first;
    }

    return baseFetch(input, firstInit);
  };
}

/** Test helper — clears the shared refresh mutex. */
export function resetSessionFetchState(): void {
  refreshInFlight = null;
}
