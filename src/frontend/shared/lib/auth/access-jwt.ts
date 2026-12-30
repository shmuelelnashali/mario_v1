/**
 * Optimistic JWT expiry peek for proxy/session gates.
 * Does not verify signature — DAL still authorizes.
 */
export function isAccessJwtClearlyExpired(
  token: string,
  nowMs: number = Date.now(),
): boolean {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return true;
  }
  const payloadPart = parts[1];
  if (!payloadPart) {
    return true;
  }
  try {
    // Browser-safe base64url decode (avoid Node Buffer polyfill in client chunks).
    const padded = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
    const padLength = (4 - (padded.length % 4)) % 4;
    const base64 = padded + "=".repeat(padLength);
    const json = atob(base64);
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload.exp !== "number") {
      return true;
    }
    return payload.exp * 1000 <= nowMs;
  } catch {
    return true;
  }
}
