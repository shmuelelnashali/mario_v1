import "server-only";

import { AUTH_COOKIE_CLEAR } from "./cookie-names";

export type AuthCookieOptions = {
  httpOnly: true;
  secure: true;
  sameSite: "strict";
  path: "/";
  maxAge?: number;
};

/**
 * Cookie flags per architecture: HttpOnly + Secure + SameSite=Strict.
 * Secure is always on (browsers allow Secure cookies on http://localhost).
 */
export function authCookieOptions(maxAge?: number): AuthCookieOptions {
  return {
    httpOnly: AUTH_COOKIE_CLEAR.httpOnly,
    secure: AUTH_COOKIE_CLEAR.secure,
    sameSite: AUTH_COOKIE_CLEAR.sameSite,
    path: AUTH_COOKIE_CLEAR.path,
    ...(maxAge === undefined ? {} : { maxAge }),
  };
}

/** Read a single cookie value from a Cookie request header. */
export function readCookie(
  cookieHeader: string | null,
  name: string,
): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eq).trim();
    if (key !== name) {
      continue;
    }
    const raw = trimmed.slice(eq + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}

/** Build a Set-Cookie header value. */
export function serializeAuthCookie(
  name: string,
  value: string,
  options: AuthCookieOptions & { maxAge?: number },
): string {
  const segments = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path}`,
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
  ];
  if (options.maxAge !== undefined) {
    segments.push(`Max-Age=${options.maxAge}`);
  }
  return segments.join("; ");
}

/** Expire an auth cookie (logout / clear). */
export function serializeClearAuthCookie(name: string): string {
  return serializeAuthCookie(name, "", { ...AUTH_COOKIE_CLEAR });
}
