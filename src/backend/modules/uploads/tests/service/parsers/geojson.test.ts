import { describe, expect, it } from "vitest";

import {
  geometrySourceCell,
  isGeoJsonGeometry,
  isGeometrySourceColumn,
} from "../../../service/parsers/geojson";

describe("geometry source helpers", () => {
  it("recognizes FeatureCollection and plain geometry column names", () => {
    expect(isGeometrySourceColumn("geometry_geojson")).toBe(true);
    expect(isGeometrySourceColumn("geometry")).toBe(true);
    expect(isGeometrySourceColumn("name")).toBe(false);
  });

  it("detects GeoJSON geometry objects", () => {
    expect(isGeoJsonGeometry({ type: "Point", coordinates: [1, 2] })).toBe(
      true,
    );
    expect(isGeoJsonGeometry({ type: "Feature", geometry: null })).toBe(false);
    expect(isGeoJsonGeometry(null)).toBe(false);
  });

  it("stringifies geometry objects and accepts GeoJSON text", () => {
    const point = { type: "Point", coordinates: [35.5, 32.8] };
    expect(geometrySourceCell(point)).toBe(JSON.stringify(point));
    expect(geometrySourceCell(JSON.stringify(point))).toBe(
      JSON.stringify(point),
    );
    expect(geometrySourceCell("not-geometry")).toBeNull();
    expect(geometrySourceCell({ type: "Feature", properties: {} })).toBeNull();
  });
});
