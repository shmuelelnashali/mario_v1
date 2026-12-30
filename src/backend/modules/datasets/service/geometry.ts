import "server-only";

const LAST_COORDINATE_RE = /(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)?\s*$/;

/**
 * End point of a LINESTRING as a POINT WKT, or null for any other geometry
 * (regex-level detection; PostGIS validation is a later, optional upgrade).
 */
export function lastPointWkt(wkt: string): string | null {
  if (!/LINESTRING/i.test(wkt)) return null;
  const match = LAST_COORDINATE_RE.exec(wkt);
  if (!match) return null;
  return `POINT(${match[1]} ${match[2]})`;
}
