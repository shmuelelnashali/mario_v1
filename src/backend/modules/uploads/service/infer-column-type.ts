import "server-only";

export type InferredPgType = "boolean" | "bigint" | "double precision" | "text";

const BOOLEAN = /^(true|false)$/i;
const INTEGER = /^[-+]?\d{1,18}$/;
const LEADING_ZERO = /^[-+]?0\d/;
const DECIMAL = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;

export function inferPgType(values: string[]): InferredPgType {
  const present = values.map((value) => value.trim()).filter(Boolean);
  if (present.length === 0) {
    return "text";
  }
  if (present.every((value) => BOOLEAN.test(value))) {
    return "boolean";
  }
  if (present.some((value) => LEADING_ZERO.test(value))) {
    return "text";
  }
  if (present.every((value) => INTEGER.test(value))) {
    return "bigint";
  }
  if (present.every((value) => DECIMAL.test(value))) {
    return "double precision";
  }
  return "text";
}
