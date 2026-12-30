const EMPTY_VALUE = "—";

/** A raw column value as card text: empty cells show a dash, not "null". */
export function formatProperty(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return EMPTY_VALUE;
  }
  if (typeof value === "string") {
    return value;
  }
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return value.toString();
  }
  // Values come from JSON, so anything left is an object or an array.
  return JSON.stringify(value);
}
