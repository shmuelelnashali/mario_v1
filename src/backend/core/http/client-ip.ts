import "server-only";

/**
 * Resolve the client IP behind a reverse proxy that *appends* to X-Forwarded-For.
 *
 * Attackers can set the leftmost XFF values. With `trustedProxyHops = N`, we take
 * the entry `N` from the right (the address added by the Nth trusted hop).
 * Example: XFF `spoof, real` and hops=1 → `real`.
 *
 * When hops is 0, proxy headers are ignored (direct / untrusted edge).
 */
export function resolveClientIp(
  headers: Headers,
  trustedProxyHops: number,
): string | null {
  const hops = Math.max(0, Math.floor(trustedProxyHops));
  if (hops === 0) {
    return null;
  }

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      const index = Math.max(0, parts.length - hops);
      return parts[index] ?? null;
    }
  }

  const realIp = headers.get("x-real-ip")?.trim();
  return realIp || null;
}
