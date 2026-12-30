/**
 * Seed data for the mock file API (`pnpm mock-file-api`): files grouped by
 * item, each file with one or more layers, written as one NDJSON file per
 * layer. Every feature line holds a WKT `geometry`, a `feature_id` and the
 * layer's properties as a JSON `feature_attributes` string (`[{key, value}]`,
 * a property without a value is left out); the API adds the file metadata.
 *
 * Includes a heavy layer (default 1,200,000 points), two files that both have
 * a layer named `poles` with the same field keys (they share a group), and
 * a file in a second item, so a count is only meaningful per file + layer.
 *
 * Deterministic: the same files every run (seeded random).
 *
 * Usage: pnpm mock-file-seed [--heavy 1200000] [--out mock-file-data]
 */
// Place and street names in the sample data:
// cspell:words Jabotinsky Yehuda Ramat Holon Petah Tikva Herzliya GEOGCS SPHEROID PRIMEM

import { createHash } from "node:crypto";
import { once } from "node:events";
import { createWriteStream, mkdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type {
  MockCatalog,
  MockField,
  MockGeometryType,
  MockSpatialReference,
} from "./mock-file-api/types";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function argValue(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback;
}

const HEAVY_COUNT = Number(argValue("heavy", "1200000"));
const OUT_DIR = path.resolve(root, argValue("out", "mock-file-data"));

// --- seeded random -----------------------------------------------------------

let seed = 20_261_222;

/** mulberry32: small, fast, and the same sequence for the same seed. */
function random(): number {
  seed = (seed + 0x6d_2b_79_f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
}

function pick<T>(items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error("pick from an empty list");
  return item;
}

function between(min: number, max: number): number {
  return min + random() * (max - min);
}

function chance(share: number): boolean {
  return random() < share;
}

// --- geometry (WGS84, central Israel) ----------------------------------------

const AREA = { west: 34.7, east: 35.0, south: 31.9, north: 32.2 };
const round = (value: number) => Math.round(value * 1e6) / 1e6;

type Position = [number, number];

function randomPosition(): Position {
  return [
    round(between(AREA.west, AREA.east)),
    round(between(AREA.south, AREA.north)),
  ];
}

function coords(points: Position[]): string {
  return points.map(([lon, lat]) => `${lon} ${lat}`).join(", ");
}

function pointWkt(): string {
  const [lon, lat] = randomPosition();
  return `POINT (${lon} ${lat})`;
}

function lineWkt(): string {
  let current = randomPosition();
  const points = [current];
  const steps = 2 + Math.floor(random() * 4);
  for (let step = 0; step < steps; step += 1) {
    current = [
      round(current[0] + between(-0.002, 0.002)),
      round(current[1] + between(-0.002, 0.002)),
    ];
    points.push(current);
  }
  return `LINESTRING (${coords(points)})`;
}

function polygonWkt(): string {
  const [lon, lat] = randomPosition();
  const width = between(0.0002, 0.001);
  const height = between(0.0002, 0.001);
  const ring: Position[] = [
    [lon, lat],
    [round(lon + width), lat],
    [round(lon + width), round(lat + height)],
    [lon, round(lat + height)],
    [lon, lat],
  ];
  return `POLYGON ((${coords(ring)}))`;
}

// --- layers ------------------------------------------------------------------

type Properties = Record<string, string | number | boolean | null>;

const GEOMETRY: Record<MockGeometryType, () => string> = {
  point: pointWkt,
  line: lineWkt,
  polygon: polygonWkt,
};

type LayerSpec = {
  layerName: string;
  count: number;
  geometryType: MockGeometryType;
  /** Keys of the properties, in the order `properties` returns them. */
  fieldKeys: string[];
  properties: (index: number) => Properties;
};

type FileSpec = {
  fileId: string;
  itemId: string;
  name: string;
  extension: string;
  recordCollectionTime: string;
  createDate: string;
  lastModifiedDate: string;
  layers: LayerSpec[];
};

const GEOMETRY_NAMES: Record<MockGeometryType, string> = {
  point: "Point",
  line: "Polyline",
  polygon: "Polygon",
};

const SPATIAL_REFERENCE: MockSpatialReference = {
  epsg: 4326,
  wkt: 'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]',
  isGuessed: false,
  name: "WGS 84",
};

function aliasOf(key: string): string {
  const spaced = key.replaceAll("_", " ");
  return `${spaced.charAt(0).toUpperCase()}${spaced.slice(1)}`;
}

const POLE_KEYS = ["pole_no", "height_m", "material", "status", "has_light"];
const STATUSES = ["active", "planned", "retired"] as const;
const MATERIALS = ["steel", "concrete", "wood", "pvc"] as const;
const ROAD_KINDS = ["urban", "interurban", "access"] as const;
const LAND_USES = ["residential", "commercial", "public", "agricultural"];
const STREETS = ["Herzl", "Rothschild", "Weizmann", "Jabotinsky", "Ben Yehuda"];
const CITIES = ["Tel Aviv", "Ramat Gan", "Holon", "Petah Tikva", "Herzliya"];

/** Mostly registered, sometimes left out, sometimes an empty text. */
function ownerNote(): string | null {
  const draw = random();
  if (draw < 0.2) return null;
  return draw < 0.3 ? "" : "registered";
}

const FILES: FileSpec[] = [
  {
    fileId: "city-infrastructure",
    itemId: "ITEM-1001",
    name: "city-infrastructure.gdb",
    extension: "gdb",
    recordCollectionTime: "2026-11-03T09:30:00Z",
    createDate: "2026-11-03T10:00:00Z",
    lastModifiedDate: "2026-11-05T08:12:00Z",
    layers: [
      {
        layerName: "poles",
        count: 2000,
        geometryType: "point",
        fieldKeys: POLE_KEYS,
        properties: (index) => ({
          pole_no: `P-${String(index + 1).padStart(5, "0")}`,
          height_m: Math.round(between(6, 14) * 10) / 10,
          material: pick(MATERIALS),
          status: pick(STATUSES),
          has_light: chance(0.7),
        }),
      },
      {
        layerName: "roads",
        count: 800,
        geometryType: "line",
        fieldKeys: ["road_name", "road_kind", "lanes", "speed_limit"],
        properties: (index) => ({
          road_name: `${pick(STREETS)} ${index + 1}`,
          road_kind: pick(ROAD_KINDS),
          lanes: 1 + Math.floor(random() * 4),
          speed_limit: pick([30, 50, 70, 90]),
        }),
      },
      {
        layerName: "parcels",
        count: 500,
        geometryType: "polygon",
        fieldKeys: [
          "parcel_no",
          "block_no",
          "land_use",
          "area_sqm",
          "owner_note",
        ],
        properties: (index) => ({
          parcel_no: 6000 + index,
          block_no: 100 + Math.floor(index / 25),
          land_use: pick(LAND_USES),
          area_sqm: Math.round(between(150, 4000)),
          owner_note: ownerNote(),
        }),
      },
    ],
  },
  {
    fileId: "water-network",
    itemId: "ITEM-1001",
    name: "water-network.gdb",
    extension: "gdb",
    recordCollectionTime: "2026-10-18T14:00:00Z",
    createDate: "2026-10-18T15:30:00Z",
    lastModifiedDate: "2026-10-20T11:45:00Z",
    layers: [
      {
        layerName: "pipes",
        count: 1200,
        geometryType: "line",
        fieldKeys: ["diameter_mm", "material", "pressure_bar", "status"],
        properties: () => ({
          diameter_mm: pick([50, 80, 100, 150, 200]),
          material: pick(MATERIALS),
          pressure_bar: Math.round(between(2, 10) * 10) / 10,
          status: pick(STATUSES),
        }),
      },
      {
        layerName: "poles",
        count: 300,
        geometryType: "point",
        fieldKeys: POLE_KEYS,
        properties: (index) => ({
          pole_no: `W-${String(index + 1).padStart(4, "0")}`,
          height_m: Math.round(between(6, 14) * 10) / 10,
          material: pick(MATERIALS),
          status: pick(STATUSES),
          has_light: chance(0.4),
        }),
      },
    ],
  },
  {
    fileId: "national-addresses",
    itemId: "ITEM-2002",
    name: "national-addresses.gdb",
    extension: "gdb",
    recordCollectionTime: "2026-12-01T06:15:00Z",
    createDate: "2026-12-01T07:00:00Z",
    lastModifiedDate: "2026-12-01T07:00:00Z",
    layers: [
      {
        layerName: "addresses",
        count: HEAVY_COUNT,
        geometryType: "point",
        fieldKeys: ["city", "street", "house_no", "entrance", "floors"],
        properties: () => ({
          city: pick(CITIES),
          street: pick(STREETS),
          house_no: 1 + Math.floor(random() * 220),
          entrance: chance(0.15) ? pick(["A", "B", "C"]) : null,
          floors: 1 + Math.floor(random() * 30),
        }),
      },
    ],
  },
];

// --- writing -----------------------------------------------------------------

const LINES_PER_WRITE = 2000;

async function writeLayer(file: FileSpec, layer: LayerSpec): Promise<string> {
  const relative = path.join(file.fileId, `${layer.layerName}.ndjson`);
  const target = path.join(OUT_DIR, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  const stream = createWriteStream(target);
  let batch: string[] = [];
  for (let index = 0; index < layer.count; index += 1) {
    const attributes = Object.entries(layer.properties(index))
      .filter(([, value]) => value !== null)
      .map(([key, value]) => ({ key, value: String(value) }));
    const record = {
      geometry: GEOMETRY[layer.geometryType](),
      feature_id: `${file.fileId}-${layer.layerName}-${index + 1}`,
      feature_attributes: JSON.stringify(attributes),
    };
    batch.push(JSON.stringify(record));
    if (batch.length >= LINES_PER_WRITE) {
      if (!stream.write(`${batch.join("\n")}\n`)) {
        await once(stream, "drain");
      }
      batch = [];
    }
  }
  if (batch.length > 0) {
    stream.write(`${batch.join("\n")}\n`);
  }
  stream.end();
  await once(stream, "finish");
  return relative;
}

function fieldsOf(layer: LayerSpec): MockField[] {
  return layer.fieldKeys.map((key) => ({ alias: aliasOf(key), key }));
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const catalog: MockCatalog = { files: [] };
  for (const file of FILES) {
    const layers: MockCatalog["files"][number]["layers"] = [];
    for (const layer of file.layers) {
      const dataFile = await writeLayer(file, layer);
      layers.push({
        name: layer.layerName,
        fields: fieldsOf(layer),
        spatialReference: SPATIAL_REFERENCE,
        geometryType: GEOMETRY_NAMES[layer.geometryType],
        entity_count: layer.count,
        data_file: dataFile,
      });
      console.log(
        `${file.fileId}/${layer.layerName}: ${layer.count.toLocaleString()} features (${statSync(path.join(OUT_DIR, dataFile)).size} bytes)`,
      );
    }
    catalog.files.push({
      file_id: file.fileId,
      item_id: file.itemId,
      file_name: file.name,
      file_path: `/data/${file.itemId}/${file.name}`,
      file_md5: createHash("md5").update(file.fileId).digest("hex"),
      extension: file.extension,
      record_collection_time: file.recordCollectionTime,
      create_date: file.createDate,
      last_modified_date: file.lastModifiedDate,
      layers,
    });
  }
  writeFileSync(
    path.join(OUT_DIR, "catalog.json"),
    `${JSON.stringify(catalog, null, 2)}\n`,
  );
  console.log(`Wrote ${OUT_DIR}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
