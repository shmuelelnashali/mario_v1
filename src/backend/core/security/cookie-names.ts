/**
 * Auth cookie names — safe for proxy / UI (no secrets, no server-only).
 * Keep in sync with OpenAPI cookieAuth / refreshCookieAuth.
 */
export const ACCESS_COOKIE = "mario_access";
export const REFRESH_COOKIE = "mario_refresh";

/**
 * Clear attributes for auth cookies — must match `serializeClearAuthCookie`
 * (HttpOnly + Secure + SameSite=Strict + Path=/ + Max-Age=0).
 */
export const AUTH_COOKIE_CLEAR = {
  httpOnly: true,
  secure: true,
  sameSite: "strict",
  path: "/",
  maxAge: 0,
} as const;
