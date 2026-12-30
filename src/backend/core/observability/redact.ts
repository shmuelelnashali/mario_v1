import "server-only";

/** Field names never written to logs (case-insensitive match on object keys). */
const REDACT_KEYS = [
  "password",
  "password_hash",
  "token",
  "access_token",
  "refresh_token",
  "authorization",
  "cookie",
  "set-cookie",
  "secret",
  "auth_jwt_secret",
  "s3_secret_access_key",
] as const;

const REDACT_KEY_SET = new Set(
  REDACT_KEYS.map((key) => key.toLowerCase().replaceAll("_", "")),
);

function normalizeKey(key: string): string {
  return key.toLowerCase().replaceAll("-", "").replaceAll("_", "");
}

export function shouldRedactKey(key: string): boolean {
  return REDACT_KEY_SET.has(normalizeKey(key));
}

function redactValue(value: unknown, depth: number): unknown {
  if (depth > 4) {
    return "[Truncated]";
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }
  if (value !== null && typeof value === "object") {
    return redactRecord(value as Record<string, unknown>, depth + 1);
  }
  return value;
}

/** Redact sensitive keys; walks nested plain objects and arrays. */
export function redactRecord(
  input: Record<string, unknown>,
  depth = 0,
): Record<string, unknown> {
  if (depth > 4) {
    return { truncated: true };
  }

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (shouldRedactKey(key)) {
      out[key] = "[Redacted]";
      continue;
    }
    out[key] = redactValue(value, depth);
  }
  return out;
}
