import "server-only";

/**
 * Postgres unique_violation, including errors wrapped by Drizzle
 * (`DrizzleQueryError` → `cause.code`).
 */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  while (typeof current === "object" && current !== null) {
    if ("code" in current && (current as { code?: string }).code === "23505") {
      return true;
    }
    if (!("cause" in current)) {
      return false;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
