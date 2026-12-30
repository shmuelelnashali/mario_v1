/**
 * Merge Set-Cookie response headers into a request Cookie header
 * so RSC after proxy refresh sees the new access token.
 */

function parseCookiePairs(existingCookie: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!existingCookie) {
    return map;
  }
  for (const part of existingCookie.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    map.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
  }
  return map;
}

function isClearedSetCookie(header: string, value: string): boolean {
  const lowered = header.toLowerCase();
  return (
    value === "" ||
    lowered.includes("max-age=0") ||
    /expires=thu, 01 jan 1970/i.test(header)
  );
}

function applyOneSetCookie(map: Map<string, string>, header: string): void {
  const firstSegment = header.split(";")[0];
  if (!firstSegment) {
    return;
  }
  const eq = firstSegment.indexOf("=");
  if (eq <= 0) {
    return;
  }
  const name = firstSegment.slice(0, eq).trim();
  const value = firstSegment.slice(eq + 1).trim();
  if (isClearedSetCookie(header, value)) {
    map.delete(name);
    return;
  }
  map.set(name, value);
}

export function applySetCookieToRequestCookieHeader(
  existingCookie: string | null,
  setCookieHeaders: readonly string[],
): string {
  const map = parseCookiePairs(existingCookie);
  for (const header of setCookieHeaders) {
    applyOneSetCookie(map, header);
  }
  return [...map.entries()]
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}
