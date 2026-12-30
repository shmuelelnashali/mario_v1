import "server-only";

/**
 * Parse an If-Match header that carries a numeric row_version.
 * Accepts bare digits, `"n"`, or weak `W/"n"`. Invalid or empty → undefined.
 */
export function parseIfMatchRowVersion(
  header: string | null,
): number | undefined {
  if (header === null || header.trim() === "") {
    return undefined;
  }
  const trimmed = header.trim();
  const match = /^W\/"(\d+)"$|^"(\d+)"$|^(\d+)$/.exec(trimmed);
  if (!match) {
    return undefined;
  }
  return Number(match[1] ?? match[2] ?? match[3]);
}
