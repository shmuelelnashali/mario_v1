import { isAccessJwtClearlyExpired } from "./access-jwt";

export type AuthGateDecision = "allow" | "login" | "attempt_refresh";

export function isLoginPath(pathname: string): boolean {
  return pathname === "/login" || pathname.startsWith("/login/");
}

/**
 * Pure session gate used by proxy.ts.
 * - Login: never bounce away on cookie presence alone (page verifies).
 * - Protected: refresh when access is missing/expired but refresh exists.
 */
export function decideAuthGate(input: {
  pathname: string;
  access: string | undefined;
  refresh: string | undefined;
  nowMs?: number;
}): AuthGateDecision {
  const accessToken = input.access;
  const isAccessUsable =
    typeof accessToken === "string" &&
    accessToken.length > 0 &&
    !isAccessJwtClearlyExpired(accessToken, input.nowMs);

  if (isLoginPath(input.pathname)) {
    if (!isAccessUsable && input.refresh) {
      return "attempt_refresh";
    }
    return "allow";
  }

  if (!isAccessUsable && !input.refresh) {
    return "login";
  }
  if (!isAccessUsable && input.refresh) {
    return "attempt_refresh";
  }
  return "allow";
}
