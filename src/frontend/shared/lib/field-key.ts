/** English field key: lowercase letter, then up to 62 [a-z0-9_] (same rule as the server). */
const FIELD_KEY_REGEX = /^[a-z][a-z0-9_]{0,62}$/;

export function isValidFieldKey(value: string): boolean {
  return FIELD_KEY_REGEX.test(value);
}
