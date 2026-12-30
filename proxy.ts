import { type NextRequest, NextResponse } from "next/server";

import {
  ACCESS_COOKIE,
  AUTH_COOKIE_CLEAR,
  REFRESH_COOKIE,
} from "@/core/security/cookie-names";
import {
  applySetCookieToRequestCookieHeader,
  decideAuthGate,
  isLoginPath,
  silentRefreshSession,
  type SilentRefreshResult,
} from "@/shared/lib/auth";
import { loginHref } from "@/shared/lib/login-href";
import { resolveSafeNextUrl } from "@/shared/lib/safe-next-path";

/**
 * Next.js 16 proxy (replaces middleware). Optimistic session gate + silent
 * refresh when access is missing/expired but refresh is present. Refresh is
 * coalesced per token and calls the auth Route Handler (same as browser
 * refresh) — not an authorization boundary; `(app)/layout` + DAL verify.
 */

const PATHNAME_HEADER = "x-mario-pathname";

function requestPath(request: NextRequest): string {
  return `${request.nextUrl.pathname}${request.nextUrl.search}`;
}

function loginRedirect(request: NextRequest): NextResponse {
  return NextResponse.redirect(
    new URL(loginHref(requestPath(request)), request.url),
  );
}

function appendSetCookies(
  response: NextResponse,
  setCookies: readonly string[],
): NextResponse {
  for (const header of setCookies) {
    response.headers.append("set-cookie", header);
  }
  return response;
}

function nextWithRequestHeaders(
  request: NextRequest,
  mutate?: (headers: Headers) => void,
): NextResponse {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(PATHNAME_HEADER, requestPath(request));
  mutate?.(requestHeaders);
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

function nextWithRefreshedCookies(
  request: NextRequest,
  setCookies: readonly string[],
): NextResponse {
  const response = nextWithRequestHeaders(request, (headers) => {
    headers.set(
      "cookie",
      applySetCookieToRequestCookieHeader(
        request.headers.get("cookie"),
        setCookies,
      ),
    );
  });
  return appendSetCookies(response, setCookies);
}

function clearAuthCookies(response: NextResponse): NextResponse {
  response.cookies.set(ACCESS_COOKIE, "", AUTH_COOKIE_CLEAR);
  response.cookies.set(REFRESH_COOKIE, "", AUTH_COOKIE_CLEAR);
  return response;
}

function responseAfterRefresh(
  request: NextRequest,
  isLoginRoute: boolean,
  result: SilentRefreshResult,
): NextResponse {
  if (result.kind === "refreshed") {
    if (isLoginRoute) {
      const destination = resolveSafeNextUrl(
        request.nextUrl.searchParams.get("next"),
        request.url,
      );
      return appendSetCookies(
        NextResponse.redirect(destination),
        result.setCookies,
      );
    }
    return nextWithRefreshedCookies(request, result.setCookies);
  }

  if (result.kind === "rejected") {
    if (isLoginRoute) {
      return clearAuthCookies(nextWithRequestHeaders(request));
    }
    return clearAuthCookies(loginRedirect(request));
  }

  // Transient failure (network / 429 / 5xx): keep cookies for a later retry.
  if (isLoginRoute) {
    return nextWithRequestHeaders(request);
  }
  return loginRedirect(request);
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  const isLoginRoute = isLoginPath(request.nextUrl.pathname);
  const decision = decideAuthGate({
    pathname: request.nextUrl.pathname,
    access,
    refresh,
  });

  if (decision === "allow") {
    return nextWithRequestHeaders(request);
  }

  if (decision === "login" || !refresh) {
    return loginRedirect(request);
  }

  const refreshResult = await silentRefreshSession({
    refreshToken: refresh,
    refreshUrl: new URL("/api/auth/refresh", request.url),
    cookieHeader: request.headers.get("cookie") ?? "",
    requestHeaders: request.headers,
  });

  return responseAfterRefresh(request, isLoginRoute, refreshResult);
}

export const config = {
  // Skip Next internals, API, and public static assets (e.g. /mario-logo.png).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
