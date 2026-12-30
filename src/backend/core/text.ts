/**
 * A loose value (JSON params, a pg column) as text: strings as they are,
 * numbers / booleans / bigints written out, anything else none. One place,
 * so rule params, field types and work rows read values the same way.
 */
import "server-only";

/** The value as text; null for null, undefined, objects and the like. */
export function textOrNull(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string") return value;
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }
  return null;
}

/** The value as text; "" where `textOrNull` gives none. */
export function asText(value: unknown): string {
  return textOrNull(value) ?? "";
}
