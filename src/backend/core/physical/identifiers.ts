import "server-only";

import { ValidationError } from "../errors";

import { PHYSICAL_COLUMN_NAME_PATTERN } from "./column-names";

const SAFE_IDENT = PHYSICAL_COLUMN_NAME_PATTERN;

export function assertSafeSqlIdent(name: string): string {
  if (!SAFE_IDENT.test(name)) {
    throw new ValidationError(`Unsafe SQL identifier: ${name}`);
  }
  return name;
}

export function quoteIdent(name: string): string {
  assertSafeSqlIdent(name);
  return `"${name}"`;
}

export function toPhysicalColumnName(
  sourceName: string,
  index: number,
): string {
  const normalized = sourceName
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replaceAll(/^_+|_+$/g, "");
  const base = normalized.length > 0 ? normalized.slice(0, 48) : `col_${index}`;
  const candidate = /^[a-z]/.test(base) ? base : `c_${base}`;
  return assertSafeSqlIdent(candidate);
}

export function rawTableName(suffix: string): string {
  const compact = suffix
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/g, "")
    .slice(0, 16);
  return assertSafeSqlIdent(`stg_raw_${compact}`);
}

export function enrichmentTableName(suffix: string): string {
  const compact = suffix
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/g, "")
    .slice(0, 16);
  return assertSafeSqlIdent(`stg_enr_${compact}`);
}
