import "server-only";

import { cellString } from "./cell-value";
import type { ParsedTable } from "./types";

export const GEOMETRY_SOURCE_COLUMN = "geometry_geojson";

const PLAIN_GEOMETRY_SOURCE_COLUMN = "geometry";

export function isGeometrySourceColumn(sourceName: string): boolean {
  return (
    sourceName === GEOMETRY_SOURCE_COLUMN ||
    sourceName === PLAIN_GEOMETRY_SOURCE_COLUMN
  );
}

const GEOJSON_GEOMETRY_TYPES = new Set([
  "Point",
  "MultiPoint",
  "LineString",
  "MultiLineString",
  "Polygon",
  "MultiPolygon",
  "GeometryCollection",
]);

export function isGeoJsonGeometry(value: unknown): boolean {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const type = (value as { type?: unknown }).type;
  return typeof type === "string" && GEOJSON_GEOMETRY_TYPES.has(type);
}

export function geometrySourceCell(value: unknown): string | null {
  if (isGeoJsonGeometry(value)) {
    return JSON.stringify(value);
  }
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed.startsWith("{")) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return isGeoJsonGeometry(parsed) ? trimmed : null;
  } catch {
    return null;
  }
}

export function featureToRow(feature: GeoJSON.Feature): {
  record: Record<string, string>;
  keys: string[];
} {
  const properties =
    feature.properties && typeof feature.properties === "object"
      ? (feature.properties as Record<string, unknown>)
      : {};
  const record: Record<string, string> = {
    [GEOMETRY_SOURCE_COLUMN]: JSON.stringify(feature.geometry ?? null),
  };
  const keys = [GEOMETRY_SOURCE_COLUMN];
  for (const [key, value] of Object.entries(properties)) {
    keys.push(key);
    record[key] = cellString(value);
  }
  return { record, keys };
}

export function isFeatureCollection(
  value: unknown,
): value is GeoJSON.FeatureCollection {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { type?: unknown }).type === "FeatureCollection" &&
    Array.isArray((value as { features?: unknown }).features)
  );
}

export function featuresToTable(features: GeoJSON.Feature[]): ParsedTable {
  const columnSet = new Set<string>([GEOMETRY_SOURCE_COLUMN]);
  const records = features.map((feature) => {
    const { record, keys } = featureToRow(feature);
    for (const key of keys) {
      columnSet.add(key);
    }
    return record;
  });
  const columns = [...columnSet];
  return {
    columns,
    rows: records.map((record) => {
      const normalized: Record<string, string> = {};
      for (const column of columns) {
        normalized[column] = record[column] ?? "";
      }
      return normalized;
    }),
  };
}
