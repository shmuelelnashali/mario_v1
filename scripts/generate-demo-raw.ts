/**
 * Raw upload files that fit the demo standard (`pnpm seed-demo`): one GeoJSON
 * per demo catalog, mixing the entities of both its tables, with source
 * columns written the messy way real sources are ("עירוני" / "urban" /
 * "בין-עירונית ") — material for table assignment, tagging and normalizing.
 *
 * Deterministic: the same files every run (seeded random).
 *
 * Usage: pnpm demo-raw [--count 400] [--out demo-data]
 *   --count  features per file (default 400)
 *   --out    output folder, relative to the repo root (default demo-data)
 * Docs (Hebrew): docs/demo-scripts.md
 */
// Place and street names in the sample data:
// cspell:words Ramat גבירול ז'בוטינסקי פארק

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function argValue(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback;
}

const COUNT = Number(argValue("count", "400"));
const OUT_DIR = path.resolve(root, argValue("out", "demo-data"));

// --- seeded random -----------------------------------------------------------

let seed = 20_261_216;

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

/** True `share` of the time — for blanks and other dirt. */
function chance(share: number): boolean {
  return random() < share;
}

// --- geometry (WGS84, around Tel Aviv – Ramat Gan) ---------------------------

type Position = [number, number];

const AREA = { west: 34.76, east: 34.84, south: 32.04, north: 32.12 };
const METERS_PER_DEG_LAT = 111_320;
const METERS_PER_DEG_LON = 94_400; // at ~32°N

const round = (value: number) => Math.round(value * 1e6) / 1e6;

function randomPoint(): Position {
  return [
    round(between(AREA.west, AREA.east)),
    round(between(AREA.south, AREA.north)),
  ];
}

function offset([lon, lat]: Position, dx: number, dy: number): Position {
  return [
    round(lon + dx / METERS_PER_DEG_LON),
    round(lat + dy / METERS_PER_DEG_LAT),
  ];
}

/** A road-like polyline: a few segments that keep roughly one heading. */
function randomLine(segments: number, segmentMeters: number): Position[] {
  let heading = between(0, Math.PI * 2);
  const line = [randomPoint()];
  for (let i = 0; i < segments; i += 1) {
    heading += between(-0.5, 0.5);
    const last = line.at(-1) ?? randomPoint();
    line.push(
      offset(
        last,
        Math.cos(heading) * segmentMeters,
        Math.sin(heading) * segmentMeters,
      ),
    );
  }
  return line;
}

/** A rotated rectangle: a building footprint. */
function randomFootprint(): Position[] {
  const center = randomPoint();
  const width = between(12, 40);
  const depth = between(10, 30);
  const angle = between(0, Math.PI);
  const corners: [number, number][] = [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [width / 2, depth / 2],
    [-width / 2, depth / 2],
  ];
  const ring = corners.map(([x, y]) =>
    offset(
      center,
      x * Math.cos(angle) - y * Math.sin(angle),
      x * Math.sin(angle) + y * Math.cos(angle),
    ),
  );
  return [...ring, ring[0] ?? center];
}

/** An irregular blob: a park or a grove. */
function randomBlob(radiusMeters: number): Position[] {
  const center = randomPoint();
  const vertices = 10;
  const ring = Array.from({ length: vertices }, (_, i) => {
    const angle = (i / vertices) * Math.PI * 2;
    const radius = radiusMeters * between(0.7, 1.3);
    return offset(center, Math.cos(angle) * radius, Math.sin(angle) * radius);
  });
  return [...ring, ring[0] ?? center];
}

// --- dirty source values -----------------------------------------------------

/** The ways one standard value turns up in source data. */
type Variants = readonly string[];

const blankOr = (share: number, value: () => string) =>
  chance(share) ? "" : value();

function sloppy(variants: Variants): string {
  const value = pick(variants);
  // Trailing spaces and odd casing, as exported data has them.
  if (chance(0.08)) return `${value} `;
  if (chance(0.05)) return value.toUpperCase();
  return value;
}

function sourceDate(): string {
  const year = Math.floor(between(1985, 2025));
  const month = Math.floor(between(1, 13));
  const day = Math.floor(between(1, 29));
  const pad = (n: number) => String(n).padStart(2, "0");
  return pick([
    `${year}-${pad(month)}-${pad(day)}`,
    `${pad(day)}/${pad(month)}/${year}`,
    String(year),
  ]);
}

const STATUS: Variants = [
  "פעיל",
  "active",
  "Active",
  "מתוכנן",
  "planned",
  "נטוש",
  "לא פעיל",
];

const STREETS = [
  "אבן גבירול",
  "דיזנגוף",
  "אלנבי",
  "ז'בוטינסקי",
  "ביאליק",
  "הירקון",
  "בגין",
  "ארלוזורוב",
  "קפלן",
  "נמיר",
  "הרצל",
  "ויצמן",
  "ההגנה",
  "יפת",
];

// --- infrastructure: roads + underground utilities ---------------------------

type Feature = {
  type: "Feature";
  geometry: { type: string; coordinates: unknown };
  properties: Record<string, string | number>;
};

/** Source wording for each road branch of the demo hierarchy. */
const ROAD_KINDS = [
  {
    cat: ["עירוני", "עירונית", "urban"],
    sub: ["עורקי", "עורקית", "ראשי", "משני"],
    segments: 5,
    meters: 120,
  },
  {
    cat: ["עירוני", "עירונית", "urban"],
    sub: ["מקומי", "מקומית", "שכונתי", "שירות"],
    segments: 3,
    meters: 60,
  },
  {
    cat: ["בין עירוני", "בין-עירונית", "interurban"],
    sub: ["מהיר", "כביש מהיר", "אגרה", "אזורי"],
    segments: 6,
    meters: 250,
  },
  {
    cat: ["דרך עפר", "לא סלולה", "unpaved"],
    sub: ["חקלאית", "ביטחונית", "שדה"],
    segments: 4,
    meters: 90,
  },
] as const;

function roadFeature(id: number): Feature {
  const kind = pick(ROAD_KINDS);
  const isUnpaved = (kind.cat as readonly string[]).includes("unpaved");
  return {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: randomLine(kind.segments, kind.meters),
    },
    properties: {
      OBJECTID: id,
      FEATURE_KIND: sloppy(["כביש", "ROAD", "road", "דרך"]),
      NAME: blankOr(
        0.1,
        () => `${pick(STREETS)}${chance(0.3) ? " (קטע)" : ""}`,
      ),
      CATEGORY_TXT: blankOr(0.06, () => sloppy(kind.cat)),
      SUB_TXT: blankOr(0.12, () => sloppy(kind.sub)),
      SURFACE: blankOr(0.1, () =>
        isUnpaved
          ? sloppy(["עפר", "dirt", "חצץ", "gravel"])
          : sloppy(["אספלט", "asphalt", "בטון", "concrete"]),
      ),
      LANES: blankOr(0.15, () => pick(["1", "2", "2.0", "3", "4", "6"])),
      MATERIAL: "",
      DIAMETER: "",
      YEAR: blankOr(0.3, () => sourceDate()),
      STATUS: blankOr(0.1, () => sloppy(STATUS)),
    },
  };
}

const UTILITY_KINDS = [
  {
    kind: ["צנרת מים", "water pipe", "קו מים"],
    network: ["מים", "water"],
    material: ["פלדה", "steel", "PVC", "pvc", "פלסטיק"],
  },
  {
    kind: ["מגוף", "valve", "ברז"],
    network: ["מים", "water"],
    material: ["ברזל יצוק", "cast iron"],
  },
  {
    kind: ["צנרת ביוב", "sewer pipe", "קו ביוב"],
    network: ["ביוב", "sewer", "ביוב עירוני"],
    material: ["בטון", "concrete", "PVC"],
  },
  {
    kind: ["שוחה", "manhole", "שוחת ביוב"],
    network: ["ביוב", "sewer"],
    material: ["בטון", "concrete"],
  },
  {
    kind: ["כבל חשמל", "cable", "כבל"],
    network: ["חשמל", "electric", 'חח"י'],
    material: ["נחושת", "copper", "אלומיניום", "aluminum"],
  },
  {
    kind: ["ארון חשמל", "cabinet", "מרכזיה"],
    network: ["חשמל", "electric"],
    material: ["מתכת", "metal"],
  },
] as const;

function utilityFeature(id: number): Feature {
  const kind = pick(UTILITY_KINDS);
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: randomPoint() },
    properties: {
      OBJECTID: id,
      FEATURE_KIND: sloppy(kind.kind),
      NAME: `${pick(["V", "P", "M", "C"])}-${1000 + id}`,
      CATEGORY_TXT: blankOr(0.06, () => sloppy(kind.network)),
      SUB_TXT: "",
      SURFACE: "",
      LANES: "",
      MATERIAL: blankOr(0.15, () => sloppy(kind.material)),
      DIAMETER: blankOr(0.25, () =>
        pick(["50", "110", "110mm", "160", "160.0", '8"', "315"]),
      ),
      YEAR: blankOr(0.2, () => sourceDate()),
      STATUS: blankOr(0.1, () => sloppy(STATUS)),
    },
  };
}

// --- urban planning: buildings + green areas ---------------------------------

const BUILDING_USES: Variants = [
  "מגורים",
  "residential",
  "דירות",
  "בית פרטי",
  "דו משפחתי",
  "מגדל מגורים",
  "מסחר",
  "commercial",
  "חנות",
  "קניון",
  "משרדים",
  "office",
  "בית ספר",
  "school",
  "גן ילדים",
  "מרפאה",
  "קופת חולים",
  "בית חולים",
];

function buildingFeature(id: number): Feature {
  return {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [randomFootprint()] },
    properties: {
      OBJECTID: id,
      KIND: sloppy(["מבנה", "building", "בניין", "bldg"]),
      NAME: blankOr(
        0.4,
        () => `${pick(STREETS)} ${Math.floor(between(1, 120))}`,
      ),
      USE_TXT: blankOr(0.08, () => sloppy(BUILDING_USES)),
      FLOORS: blankOr(0.12, () =>
        pick(["1", "2", "3", "4", "8", "12", "25", "קרקע", "3.0"]),
      ),
      BUILT: blankOr(0.25, () => sourceDate()),
      VEGETATION: "",
      MAINTENANCE: "",
      STATUS: blankOr(0.1, () => sloppy(STATUS)),
    },
  };
}

const GREEN_KINDS = [
  {
    kind: ["פארק", "park", "גן ציבורי"],
    veg: ["דשא", "מדשאה", "lawn", "עצים", "שיחים"],
    radius: 150,
  },
  {
    kind: ["יער", "forest", "חורשה"],
    veg: ["אורן", "pine", "אלון", "oak", "מעורב"],
    radius: 300,
  },
  {
    kind: ["גינה", "garden", "גינה ציבורית"],
    veg: ["דשא", "פרחים", "flowers"],
    radius: 40,
  },
] as const;

function greenFeature(id: number): Feature {
  const kind = pick(GREEN_KINDS);
  return {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [randomBlob(kind.radius)] },
    properties: {
      OBJECTID: id,
      KIND: sloppy(kind.kind),
      NAME: blankOr(
        0.3,
        () => `${pick(["גן", "פארק", "חורשת"])} ${pick(STREETS)}`,
      ),
      USE_TXT: "",
      FLOORS: "",
      BUILT: "",
      VEGETATION: blankOr(0.1, () => sloppy(kind.veg)),
      MAINTENANCE: blankOr(0.2, () =>
        sloppy(["גבוה", "גבוהה", "high", "בינוני", "medium", "נמוך", "low"]),
      ),
      STATUS: blankOr(0.1, () => sloppy(STATUS)),
    },
  };
}

// --- write ---------------------------------------------------------------------

type FileSpec = {
  name: string;
  /** Feature makers and their share of the file. */
  makers: [make: (id: number) => Feature, share: number][];
};

const FILES: FileSpec[] = [
  {
    name: "infrastructure_raw.geojson",
    makers: [
      [roadFeature, 0.55],
      [utilityFeature, 0.45],
    ],
  },
  {
    name: "urban_planning_raw.geojson",
    makers: [
      [buildingFeature, 0.75],
      [greenFeature, 0.25],
    ],
  },
];

function maker(spec: FileSpec): (id: number) => Feature {
  let roll = random();
  for (const [make, share] of spec.makers) {
    if (roll < share) return make;
    roll -= share;
  }
  const last = spec.makers.at(-1);
  if (!last) throw new Error(`${spec.name}: no feature makers`);
  return last[0];
}

function main(): void {
  if (!Number.isInteger(COUNT) || COUNT < 1) {
    throw new Error("--count must be a positive integer");
  }
  mkdirSync(OUT_DIR, { recursive: true });
  for (const spec of FILES) {
    const features = Array.from({ length: COUNT }, (_, i) =>
      maker(spec)(i + 1),
    );
    const file = path.join(OUT_DIR, spec.name);
    writeFileSync(
      file,
      JSON.stringify({ type: "FeatureCollection", features }, null, 1),
      "utf8",
    );
    console.log(`+ ${file} (${features.length} features)`);
  }
}

main();
