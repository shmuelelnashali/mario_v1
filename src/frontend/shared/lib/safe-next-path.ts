import { isLoginPath } from "./auth/auth-gate";

function isUnsafeRelativePath(trimmed: string): boolean {
  return (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\")
  );
}

function normalizedNextPath(url: URL, fallback: string): string {
  if (url.origin !== "http://mario.invalid") {
    return fallback;
  }
  // Dot-segment normalization can turn `/.//evil` into pathname `//evil`.
  if (!url.pathname.startsWith("/") || url.pathname.startsWith("//")) {
    return fallback;
  }
  if (isLoginPath(url.pathname)) {
    return fallback;
  }
  return `${url.pathname}${url.search}${url.hash}` || fallback;
}

/**
 * Allow only same-origin relative paths for post-login redirects.
 * Rejects protocol-relative URLs, backslashes, absolute URLs, and login loops.
 */
export function safeNextPath(
  raw: string | null | undefined,
  fallback = "/",
): string {
  if (!raw) {
    return fallback;
  }
  const trimmed = raw.trim();
  if (isUnsafeRelativePath(trimmed)) {
    return fallback;
  }
  try {
    return normalizedNextPath(
      new URL(trimmed, "http://mario.invalid"),
      fallback,
    );
  } catch {
    return fallback;
  }
}

/**
 * Resolve a post-login path against a request base and refuse cross-origin results.
 */
export function resolveSafeNextUrl(
  raw: string | null | undefined,
  base: string | URL,
  fallback = "/",
): URL {
  const path = safeNextPath(raw, fallback);
  const baseUrl = new URL(typeof base === "string" ? base : base.href);
  const destination = new URL(path, baseUrl);
  if (destination.origin !== baseUrl.origin) {
    return new URL(fallback, baseUrl);
  }
  return destination;
}
