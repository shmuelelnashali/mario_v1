import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  inspectJsonWithSamples,
  openJsonImport,
  parseJsonTable,
} from "../../../service/parsers/json";

describe("json parser", () => {
  it("discovers nested object arrays and flattens rows", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-json-"));
    const filePath = join(dir, "sample.json");
    await writeFile(
      filePath,
      JSON.stringify({
        cities: [{ name: "TLV", meta: { code: "TA" } }],
      }),
      "utf8",
    );

    const { layers } = await inspectJsonWithSamples(filePath, 10);
    expect(layers.map((layer) => layer.key)).toContain("cities");
    const table = await parseJsonTable(filePath, "cities");
    expect(table.columns).toEqual(
      expect.arrayContaining(["name", "meta.code"]),
    );
    expect(table.rows[0]).toMatchObject({ name: "TLV", "meta.code": "TA" });
  });

  it("reads a GeoJSON FeatureCollection as one layer with whole geometries", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-geojson-"));
    const filePath = join(dir, "parcels.json");
    const polygon = {
      type: "Polygon",
      coordinates: [
        [
          [-114.03, 40.73],
          [-114.02, 40.73],
          [-114.02, 40.74],
          [-114.03, 40.73],
        ],
      ],
    };
    await writeFile(
      filePath,
      JSON.stringify({
        type: "FeatureCollection",
        features: [
          { type: "Feature", geometry: polygon, properties: { release: "2" } },
          { type: "Feature", geometry: null, properties: { owner: "x" } },
        ],
      }),
      "utf8",
    );

    const { layers } = await inspectJsonWithSamples(filePath, 10);
    const table = await parseJsonTable(filePath, "features");

    expect(layers).toEqual([
      { key: "features", display_name: "GeoJSON", row_count_estimate: 2 },
    ]);
    expect(table.columns).toEqual(["geometry_geojson", "release", "owner"]);
    expect(JSON.parse(table.rows[0]?.geometry_geojson ?? "")).toEqual(polygon);
    expect(table.rows[1]).toEqual({
      geometry_geojson: "null",
      release: "",
      owner: "x",
    });
  });

  it("yields GeoJSON rows without a prebuilt rows table and fills column gaps", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-geojson-open-"));
    const filePath = join(dir, "parcels.json");
    await writeFile(
      filePath,
      JSON.stringify({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [1, 2] },
            properties: { release: "2" },
          },
          {
            type: "Feature",
            geometry: null,
            properties: { owner: "x" },
          },
        ],
      }),
      "utf8",
    );

    const opened = await openJsonImport(filePath, "features", {
      columns: ["geometry_geojson", "release", "owner"],
    });
    const rows = [...opened.rows];

    expect(opened.rowCount).toBe(2);
    expect(opened.columns).toEqual(["geometry_geojson", "release", "owner"]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      geometry_geojson: JSON.stringify({
        type: "Point",
        coordinates: [1, 2],
      }),
      release: "2",
      owner: "",
    });
    expect(rows[1]).toEqual({
      geometry_geojson: "null",
      release: "",
      owner: "x",
    });
  });

  it("yields flattened JSON layer rows using configured columns", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-json-open-"));
    const filePath = join(dir, "sample.json");
    await writeFile(
      filePath,
      JSON.stringify({
        cities: [{ name: "TLV", meta: { code: "TA" } }, { name: "JLM" }],
      }),
      "utf8",
    );

    const opened = await openJsonImport(filePath, "cities", {
      columns: ["name", "meta.code"],
    });
    const rows = [...opened.rows];

    expect(opened.rowCount).toBe(2);
    expect(rows).toEqual([
      { name: "TLV", "meta.code": "TA" },
      { name: "JLM", "meta.code": "" },
    ]);
  });

  it("keeps plain-JSON geometry objects as one geometry cell", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-json-geom-obj-"));
    const filePath = join(dir, "points.json");
    const point = { type: "Point", coordinates: [35.5, 32.8] };
    await writeFile(
      filePath,
      JSON.stringify([{ id: 1, name: "A", geometry: point }]),
      "utf8",
    );

    const table = await parseJsonTable(filePath, "default");
    expect(table.columns).toEqual(["id", "name", "geometry"]);
    expect(JSON.parse(table.rows[0]?.geometry ?? "")).toEqual(point);
  });

  it("keeps plain-JSON geometry GeoJSON strings as one geometry cell", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-json-geom-str-"));
    const filePath = join(dir, "points.json");
    const geometry = JSON.stringify({
      type: "Point",
      coordinates: [35.53, 32.79],
    });
    await writeFile(
      filePath,
      JSON.stringify([
        {
          id: 1,
          name: "Haifa",
          latitude: 32.79,
          longitude: 35.53,
          geometry,
        },
      ]),
      "utf8",
    );

    const table = await parseJsonTable(filePath, "default");
    expect(table.columns).toEqual(
      expect.arrayContaining([
        "id",
        "name",
        "latitude",
        "longitude",
        "geometry",
      ]),
    );
    expect(table.rows[0]?.geometry).toBe(geometry);
  });
});
