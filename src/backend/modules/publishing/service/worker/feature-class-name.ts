import "server-only";

import { PublishError } from "../../errors";

/** One target table is one feature class per kind of geometry. */
export type FeatureClassKind =
  "POINT" | "LINE" | "POLYGON" | "MULTIPOINT" | "EMPTY";

const KIND_BY_GEOMETRY: ReadonlyMap<string, FeatureClassKind> = new Map([
  ["POINT", "POINT"],
  ["LINESTRING", "LINE"],
  ["MULTILINESTRING", "LINE"],
  ["POLYGON", "POLYGON"],
  ["MULTIPOLYGON", "POLYGON"],
  ["MULTIPOINT", "MULTIPOINT"],
]);

/** Oracle's limit in the target database is 30 characters. */
const ORACLE_NAME = /^[A-Z][A-Z0-9_$#]{0,29}$/;

/** Null for a geometry no feature class takes, as a collection. */
export function kindOfGeometry(type: string | null): FeatureClassKind | null {
  return type === null ? "EMPTY" : (KIND_BY_GEOMETRY.get(type) ?? null);
}

export function oracleName(name: string, what: string): string {
  const upper = name.trim().toUpperCase();
  if (!ORACLE_NAME.test(upper)) {
    throw new PublishError(
      `${what} "${upper}" is not a valid Oracle name (letters, digits and _, at most 30 characters)`,
    );
  }
  return upper;
}

export function featureClassName(
  tableKey: string,
  kind: FeatureClassKind,
): string {
  return oracleName(`${tableKey}_${kind}`, "Feature class name");
}
