/**
 * Local demo content: catalogs, tables, approved fields, and two datasets.
 * Goes through the real HTTP API (upload → inspect → associate → import), so
 * the app must be running (`pnpm dev`) and the Super Admin must exist
 * (`pnpm seed-admin`).
 *
 * Catalogs / tables / fields are idempotent (reused by key). Datasets are
 * uploaded again on every run.
 *
 * Usage: pnpm seed-demo-datasets
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function stripQuotes(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function applyEnvLine(line: string): void {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) {
    return;
  }
  const eqIndex = trimmed.indexOf("=");
  if (eqIndex <= 0) {
    return;
  }
  const key = trimmed.slice(0, eqIndex).trim();
  const value = stripQuotes(trimmed.slice(eqIndex + 1).trim());
  if (process.env[key] === undefined) {
    process.env[key] = value;
  }
}

function loadEnvFile(filePath: string): void {
  try {
    for (const line of readFileSync(filePath, "utf8").split("\n")) {
      applyEnvLine(line);
    }
  } catch {
    // optional
  }
}

loadEnvFile(path.join(root, ".env.local"));
loadEnvFile(path.join(root, ".env"));

// --- HTTP client ---------------------------------------------------------

type Session = { baseUrl: string; cookie: string };

/** Session + per-run cache of approved field definition ids by key. */
type SeedContext = { session: Session; definitions: Map<string, string> };

type ApiRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  route: string;
  json?: unknown;
  form?: FormData;
  headers?: Record<string, string>;
};

type ListResponse<T> = { items: T[] };
type Catalog = { id: string; key: string };
type CatalogTable = { id: string; key: string };
type FieldDefinition = {
  id: string;
  key: string;
  status: string;
  row_version: number;
};
type TableField = { field_definition_id: string; catalog_table_id: string };
type UploadBatch = { batch_id: string };
type Upload = { upload_id: string };
type ImportResult = { dataset_id: string; run_id: string };

async function api<T>(session: Session, request: ApiRequest): Promise<T> {
  const headers: Record<string, string> = {
    cookie: session.cookie,
    ...request.headers,
  };
  let body: BodyInit | undefined;
  if (request.form) {
    body = request.form;
  } else if (request.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(request.json);
  }
  const response = await fetch(`${session.baseUrl}${request.route}`, {
    method: request.method,
    headers,
    body,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(
      `${request.method} ${request.route} → ${response.status} ${text}`,
    );
  }
  return (text ? JSON.parse(text) : null) as T;
}

async function login(baseUrl: string): Promise<Session> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required (run pnpm seed-admin first)",
    );
  }
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    throw new Error(
      `App is not reachable at ${baseUrl} — start it with pnpm dev`,
    );
  }
  if (!response.ok) {
    throw new Error(`Login as ${email} failed (${response.status})`);
  }
  const cookie = response.headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");
  return { baseUrl, cookie };
}

// --- catalog structure ---------------------------------------------------

type CatalogSpec = {
  key: string;
  alias: string;
  displayName: string;
  description: string;
};

type FieldSpec = {
  key: string;
  labelHe: string;
  dataType: "text" | "short" | "long" | "double" | "date" | "wkt";
  typeParams?: Record<string, unknown>;
};

type TableSpec = {
  key: string;
  alias: string;
  displayName: string;
  fields: FieldSpec[];
};

async function ensureCatalog(
  { session }: SeedContext,
  spec: CatalogSpec,
): Promise<string> {
  const { items } = await api<ListResponse<Catalog>>(session, {
    method: "GET",
    route: "/api/catalogs",
  });
  const existing = items.find((catalog) => catalog.key === spec.key);
  if (existing) {
    return existing.id;
  }
  const created = await api<Catalog>(session, {
    method: "POST",
    route: "/api/catalogs",
    json: {
      key: spec.key,
      alias: spec.alias,
      display_name: spec.displayName,
      description: spec.description,
    },
  });
  console.log(`[seed-demo] catalog ${spec.key} (${created.id})`);
  return created.id;
}

/** Field definitions are global: reuse by key, otherwise propose + approve. */
async function ensureFieldDefinition(
  { session, definitions }: SeedContext,
  field: FieldSpec,
  catalogId: string,
): Promise<string> {
  const cached = definitions.get(field.key);
  if (cached) {
    return cached;
  }
  const { items } = await api<ListResponse<FieldDefinition>>(session, {
    method: "GET",
    route: "/api/field-definitions",
  });
  let definition =
    items.find((item) => item.key === field.key) ??
    (await api<FieldDefinition>(session, {
      method: "POST",
      route: "/api/field-definitions",
      json: {
        key: field.key,
        label_he: field.labelHe,
        proposed_for_catalog_id: catalogId,
      },
    }));
  if (definition.status !== "approved") {
    definition = await api<FieldDefinition>(session, {
      method: "POST",
      route: `/api/field-definitions/${definition.id}/approve`,
      headers: { "If-Match": `"${definition.row_version}"` },
    });
  }
  definitions.set(field.key, definition.id);
  return definition.id;
}

async function ensureTable(
  context: SeedContext,
  catalogId: string,
  spec: TableSpec,
): Promise<void> {
  const { session } = context;
  const tables = await api<ListResponse<CatalogTable>>(session, {
    method: "GET",
    route: `/api/catalogs/${catalogId}/tables`,
  });
  const table =
    tables.items.find((item) => item.key === spec.key) ??
    (await api<CatalogTable>(session, {
      method: "POST",
      route: `/api/catalogs/${catalogId}/tables`,
      json: {
        key: spec.key,
        alias: spec.alias,
        display_name: spec.displayName,
      },
    }));
  const existing = await api<ListResponse<TableField>>(session, {
    method: "GET",
    route: `/api/catalogs/${catalogId}/fields`,
  });

  for (const [index, field] of spec.fields.entries()) {
    const definitionId = await ensureFieldDefinition(context, field, catalogId);
    const alreadyLinked = existing.items.some(
      (item) =>
        item.field_definition_id === definitionId &&
        item.catalog_table_id === table.id,
    );
    if (alreadyLinked) {
      continue;
    }
    await api(session, {
      method: "POST",
      route: `/api/catalogs/${catalogId}/fields`,
      json: {
        field_definition_id: definitionId,
        catalog_table_id: table.id,
        data_type: field.dataType,
        type_params: field.typeParams ?? {},
        sort_order: (index + 1) * 10,
      },
    });
  }
  console.log(`[seed-demo] table ${spec.key}: ${spec.fields.length} fields`);
}

// --- demo files (deterministic) -----------------------------------------

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2 ** 31;
    return state / 2 ** 31;
  };
}

function pick(random: () => number, values: readonly string[]): string {
  return values[Math.floor(random() * values.length)] ?? values[0] ?? "";
}

type City = { name: string; lon: number; lat: number; district: string };

const CITIES: readonly City[] = [
  { name: "ירושלים", lon: 35.2137, lat: 31.7683, district: "ירושלים" },
  { name: "תל אביב-יפו", lon: 34.7818, lat: 32.0853, district: "תל אביב" },
  { name: "חיפה", lon: 34.9896, lat: 32.794, district: "חיפה" },
  { name: "באר שבע", lon: 34.7913, lat: 31.2518, district: "הדרום" },
  { name: "נתניה", lon: 34.8532, lat: 32.3215, district: "המרכז" },
  { name: "אשדוד", lon: 34.6553, lat: 31.8044, district: "הדרום" },
  { name: "ראשון לציון", lon: 34.7894, lat: 31.973, district: "המרכז" },
  { name: "פתח תקווה", lon: 34.8878, lat: 32.0871, district: "המרכז" },
  { name: "חולון", lon: 34.7747, lat: 32.0158, district: "תל אביב" },
  { name: "רמת גן", lon: 34.8248, lat: 32.0684, district: "תל אביב" },
  { name: "אילת", lon: 34.9519, lat: 29.5577, district: "הדרום" },
  { name: "טבריה", lon: 35.5312, lat: 32.7959, district: "הצפון" },
  { name: "נצרת", lon: 35.3035, lat: 32.6996, district: "הצפון" },
  { name: "עכו", lon: 35.0818, lat: 32.9281, district: "הצפון" },
  { name: "הרצליה", lon: 34.8443, lat: 32.1624, district: "תל אביב" },
];

function cityAt(index: number): City {
  const city = CITIES[index % CITIES.length];
  if (!city) {
    throw new Error("CITIES must not be empty");
  }
  return city;
}

function buildAssetsGeoJson(count: number): string {
  const random = createRandom(42);
  const assetTypes = [
    "עמוד תאורה",
    "ברז כיבוי",
    "תחנת אוטובוס",
    "פח אשפה",
    "מצלמת תנועה",
  ];
  const statuses = ["תקין", "דורש בדיקה", "לא תקין"];
  const features = [];
  for (let index = 1; index <= count; index++) {
    const city = cityAt(index);
    features.push({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [
          Number((city.lon + (random() - 0.5) * 0.06).toFixed(6)),
          Number((city.lat + (random() - 0.5) * 0.06).toFixed(6)),
        ],
      },
      properties: {
        asset_code: `AST-${String(index).padStart(5, "0")}`,
        asset_type: pick(random, assetTypes),
        city: city.name,
        district: city.district,
        status: pick(random, statuses),
        install_year: 1995 + Math.floor(random() * 30),
      },
    });
  }
  return JSON.stringify({ type: "FeatureCollection", features });
}

function buildParcelsCsv(count: number): string {
  const random = createRandom(7);
  const landUses = ["מגורים", "מסחר", "תעשייה", "שטח ציבורי", "חקלאות"];
  const ownerTypes = ["פרטי", "רשות מקרקעי ישראל", "רשות מקומית"];
  const rows = [
    "parcel_id,block,city,area_sqm,land_use,owner_type,last_survey",
  ];
  for (let index = 1; index <= count; index++) {
    const month = String(1 + Math.floor(random() * 12)).padStart(2, "0");
    const day = String(1 + Math.floor(random() * 28)).padStart(2, "0");
    rows.push(
      [
        `PRC-${String(index).padStart(5, "0")}`,
        6000 + Math.floor(random() * 4000),
        cityAt(index).name,
        Math.round(200 + random() * 5000),
        pick(random, landUses),
        pick(random, ownerTypes),
        `20${20 + Math.floor(random() * 6)}-${month}-${day}`,
      ].join(","),
    );
  }
  return `${rows.join("\n")}\n`;
}

// --- ingestion -----------------------------------------------------------

type DemoFile = { name: string; content: string; mime: string };

async function ingest(
  { session }: SeedContext,
  file: DemoFile,
  catalogId: string,
): Promise<void> {
  const form = new FormData();
  form.append("file", new Blob([file.content], { type: file.mime }), file.name);
  const batch = await api<UploadBatch>(session, {
    method: "POST",
    route: "/api/ingestion/upload-batches",
    json: { name: file.name },
  });
  const batchId = encodeURIComponent(batch.batch_id);
  try {
    const upload = await api<Upload>(session, {
      method: "POST",
      route: `/api/ingestion/uploads?batch_id=${batchId}`,
      form,
    });
    const base = `/api/ingestion/uploads/${upload.upload_id}`;
    await api(session, { method: "POST", route: `${base}/inspect` });
    await api(session, {
      method: "PUT",
      route: `${base}/association`,
      json: { catalog_id: catalogId },
    });
    const result = await api<ImportResult>(session, {
      method: "POST",
      route: `${base}/import`,
      headers: { "Idempotency-Key": randomUUID() },
    });
    console.log(
      `[seed-demo] ${file.name} → ${result.dataset_id} (run ${result.run_id})`,
    );
  } catch (error) {
    // Do not leave a half-configured batch behind.
    await api(session, {
      method: "DELETE",
      route: `/api/ingestion/upload-batches/${batchId}`,
    }).catch(() => undefined);
    throw error;
  }
}

// --- demo content --------------------------------------------------------

const UTILITIES: CatalogSpec = {
  key: "utilities",
  alias: "Utilities",
  displayName: "תשתיות",
  description: "נכסים עירוניים: תאורה, כיבוי אש, תחבורה ציבורית",
};

const PARCELS: CatalogSpec = {
  key: "parcels",
  alias: "Parcels",
  displayName: "חלקות",
  description: "חלקות וגושים",
};

const ROADS: CatalogSpec = {
  key: "roads",
  alias: "Roads",
  displayName: "דרכים",
  description: "רשת הדרכים",
};

const CITY_ASSETS_TABLE: TableSpec = {
  key: "city_assets",
  alias: "City assets",
  displayName: "נכסים עירוניים",
  fields: [
    {
      key: "asset_code",
      labelHe: "קוד נכס",
      dataType: "text",
      typeParams: { max_length: 20 },
    },
    {
      key: "asset_type",
      labelHe: "סוג נכס",
      dataType: "text",
      typeParams: { max_length: 50 },
    },
    {
      key: "city",
      labelHe: "עיר",
      dataType: "text",
      typeParams: { max_length: 100 },
    },
    {
      key: "district",
      labelHe: "מחוז",
      dataType: "text",
      typeParams: { max_length: 50 },
    },
    {
      key: "status",
      labelHe: "סטטוס",
      dataType: "text",
      typeParams: { max_length: 30 },
    },
    {
      key: "install_year",
      labelHe: "שנת התקנה",
      dataType: "short",
      typeParams: { min: 1900, max: 2100 },
    },
    {
      key: "geometry",
      labelHe: "גאומטריה",
      dataType: "wkt",
      typeParams: { geometry_type: "point", srid: 4326 },
    },
  ],
};

const PARCELS_TABLE: TableSpec = {
  key: "parcels",
  alias: "Parcels",
  displayName: "חלקות",
  fields: [
    {
      key: "parcel_id",
      labelHe: "מזהה חלקה",
      dataType: "text",
      typeParams: { max_length: 20 },
    },
    { key: "block", labelHe: "גוש", dataType: "long" },
    {
      key: "city",
      labelHe: "עיר",
      dataType: "text",
      typeParams: { max_length: 100 },
    },
    {
      key: "area_sqm",
      labelHe: 'שטח (מ"ר)',
      dataType: "double",
      typeParams: { precision: 12, scale: 2 },
    },
    {
      key: "land_use",
      labelHe: "ייעוד קרקע",
      dataType: "text",
      typeParams: { max_length: 50 },
    },
    {
      key: "owner_type",
      labelHe: "סוג בעלות",
      dataType: "text",
      typeParams: { max_length: 50 },
    },
    {
      key: "last_survey",
      labelHe: "סקר אחרון",
      dataType: "date",
      typeParams: { with_time: false },
    },
  ],
};

async function main(): Promise<void> {
  const baseUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(
    /\/$/,
    "",
  );
  const context: SeedContext = {
    session: await login(baseUrl),
    definitions: new Map(),
  };

  const utilitiesId = await ensureCatalog(context, UTILITIES);
  const parcelsId = await ensureCatalog(context, PARCELS);
  await ensureCatalog(context, ROADS);

  await ensureTable(context, utilitiesId, CITY_ASSETS_TABLE);
  await ensureTable(context, parcelsId, PARCELS_TABLE);

  await ingest(
    context,
    {
      name: "city-assets.geojson",
      content: buildAssetsGeoJson(2000),
      mime: "application/geo+json",
    },
    utilitiesId,
  );
  await ingest(
    context,
    { name: "parcels.csv", content: buildParcelsCsv(500), mime: "text/csv" },
    parcelsId,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
