/**
 * Demo standard for local work: two catalogs, two tables each, fields with
 * Hebrew value lists and 2–3 level hierarchies — so a fresh environment can go
 * straight to upload and processing.
 *
 * Goes through the app's own API (as the seeded Super Admin), so every rule
 * the screens enforce applies here too: identity fields, physical names,
 * field approval, hierarchy checks. Idempotent: a catalog whose key already
 * exists is left untouched; field definitions are reused by key.
 *
 * Needs: the app running (`pnpm dev`), `pnpm seed-admin` done.
 * Usage: pnpm seed-demo
 * Docs (Hebrew): docs/demo-scripts.md
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvFile(filePath: string): void {
  try {
    for (const line of readFileSync(filePath, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
      if (process.env[key] === undefined) process.env[key] = value;
    }
  } catch {
    // optional
  }
}

loadEnvFile(path.join(root, ".env.local"));
loadEnvFile(path.join(root, ".env"));

// --- demo data -------------------------------------------------------------

type DataType = "text" | "short" | "long" | "double" | "date" | "bool";

/** One value of a hierarchy, with the values that may sit under it. */
type TreeNode = { code: string; label: string; children?: TreeNode[] };

type PlainField = {
  key: string;
  label: string;
  type: DataType;
  /** A flat option list (no hierarchy). */
  options?: [code: string, label: string][];
};

type TableSpec = {
  key: string;
  alias: string;
  displayName: string;
  /** Field keys from root to leaf, with their labels. */
  hierarchy: { key: string; label: string }[];
  tree: TreeNode[];
  fields: PlainField[];
};

type CatalogSpec = {
  key: string;
  alias: string;
  displayName: string;
  description: string;
  tables: TableSpec[];
};

const n = (code: string, label: string, children?: TreeNode[]): TreeNode => ({
  code,
  label,
  children,
});

const STATUS: PlainField = {
  key: "status",
  label: "סטטוס",
  type: "text",
  options: [
    ["ACTIVE", "פעיל"],
    ["PLANNED", "מתוכנן"],
    ["ABANDONED", "נטוש"],
  ],
};

const CATALOGS: CatalogSpec[] = [
  {
    key: "infrastructure",
    alias: "Infrastructure",
    displayName: "תשתיות",
    description: "מאגר הדגמה: כבישים ותשתיות תת־קרקעיות",
    tables: [
      {
        key: "roads",
        alias: "Roads",
        displayName: "כבישים",
        hierarchy: [
          { key: "road_class", label: "סיווג דרך" },
          { key: "road_type", label: "סוג דרך" },
          { key: "road_subtype", label: "תת־סוג דרך" },
        ],
        tree: [
          n("URBAN", "עירונית", [
            n("ARTERIAL", "עורקית", [n("MAJOR", "ראשית"), n("MINOR", "משנית")]),
            n("LOCAL", "מקומית", [
              n("RESIDENTIAL", "שכונתית"),
              n("SERVICE", "שירות"),
            ]),
          ]),
          n("INTERURBAN", "בין־עירונית", [
            n("HIGHWAY", "מהירה", [n("TOLL", "אגרה"), n("FREE", "חופשית")]),
            n("REGIONAL", "אזורית", [n("PAVED", "סלולה"), n("MAJOR", "ראשית")]),
          ]),
          n("UNPAVED", "לא סלולה", [
            n("FARM", "חקלאית", [n("FIELD", "שדה")]),
            n("SECURITY", "ביטחונית", [n("PATROL", "סיור")]),
          ]),
        ],
        fields: [
          { key: "road_name", label: "שם דרך", type: "text" },
          { key: "lanes", label: "מספר נתיבים", type: "short" },
          {
            key: "surface",
            label: "סוג משטח",
            type: "text",
            options: [
              ["ASPHALT", "אספלט"],
              ["CONCRETE", "בטון"],
              ["GRAVEL", "חצץ"],
              ["DIRT", "עפר"],
            ],
          },
          STATUS,
        ],
      },
      {
        key: "utilities",
        alias: "Utilities",
        displayName: "תשתיות תת־קרקעיות",
        hierarchy: [
          { key: "network", label: "רשת" },
          { key: "asset_type", label: "סוג נכס" },
          { key: "material", label: "חומר" },
        ],
        tree: [
          n("WATER", "מים", [
            n("PIPE", "צינור", [
              n("STEEL", "פלדה"),
              n("PVC", "PVC"),
              n("PLASTIC", "פלסטיק"),
            ]),
            n("VALVE", "מגוף", [n("CAST_IRON", "ברזל יצוק")]),
          ]),
          n("SEWER", "ביוב", [
            n("PIPE", "צינור", [n("CONCRETE", "בטון"), n("PVC", "PVC")]),
            n("MANHOLE", "שוחה", [n("CONCRETE", "בטון")]),
          ]),
          n("ELECTRIC", "חשמל", [
            n("CABLE", "כבל", [
              n("COPPER", "נחושת"),
              n("ALUMINUM", "אלומיניום"),
            ]),
            n("CABINET", "ארון", [n("METAL", "מתכת")]),
          ]),
        ],
        fields: [
          { key: "install_year", label: "שנת התקנה", type: "short" },
          { key: "diameter_mm", label: "קוטר (מ״מ)", type: "double" },
          STATUS,
        ],
      },
    ],
  },
  {
    key: "urban_planning",
    alias: "Urban planning",
    displayName: "תכנון עירוני",
    description: "מאגר הדגמה: מבנים ושטחים ירוקים",
    tables: [
      {
        key: "buildings",
        alias: "Buildings",
        displayName: "מבנים",
        hierarchy: [
          { key: "land_use", label: "ייעוד" },
          { key: "use_type", label: "שימוש" },
          { key: "use_detail", label: "פירוט שימוש" },
        ],
        tree: [
          n("RESIDENTIAL", "מגורים", [
            n("APARTMENTS", "דירות", [
              n("TOWER", "מגדל"),
              n("WALKUP", "בנייה נמוכה"),
            ]),
            n("HOUSE", "בית פרטי", [
              n("DETACHED", "צמוד קרקע"),
              n("SEMI", "דו־משפחתי"),
            ]),
          ]),
          n("COMMERCIAL", "מסחר", [
            n("RETAIL", "קמעונאות", [n("MALL", "קניון"), n("SHOP", "חנות")]),
            n("OFFICE", "משרדים", [n("TOWER", "מגדל"), n("LOW", "נמוך")]),
          ]),
          n("PUBLIC", "ציבורי", [
            n("EDUCATION", "חינוך", [
              n("SCHOOL", "בית ספר"),
              n("KINDERGARTEN", "גן ילדים"),
            ]),
            n("HEALTH", "בריאות", [
              n("HOSPITAL", "בית חולים"),
              n("CLINIC", "מרפאה"),
            ]),
          ]),
        ],
        fields: [
          { key: "building_name", label: "שם מבנה", type: "text" },
          { key: "floors", label: "מספר קומות", type: "short" },
          { key: "built_on", label: "תאריך בנייה", type: "date" },
          STATUS,
        ],
      },
      {
        key: "green_areas",
        alias: "Green areas",
        displayName: "שטחים ירוקים",
        hierarchy: [
          { key: "green_type", label: "סוג שטח ירוק" },
          { key: "vegetation", label: "צמחייה" },
        ],
        tree: [
          n("PARK", "גן ציבורי", [
            n("LAWN", "מדשאה"),
            n("TREES", "עצים"),
            n("SHRUBS", "שיחים"),
          ]),
          n("FOREST", "יער", [
            n("PINE", "אורן"),
            n("OAK", "אלון"),
            n("MIXED", "מעורב"),
          ]),
          n("GARDEN", "גינה", [n("LAWN", "מדשאה"), n("FLOWERS", "פרחים")]),
        ],
        fields: [
          { key: "area_name", label: "שם שטח", type: "text" },
          {
            key: "maintenance",
            label: "רמת תחזוקה",
            type: "text",
            options: [
              ["HIGH", "גבוהה"],
              ["MEDIUM", "בינונית"],
              ["LOW", "נמוכה"],
            ],
          },
        ],
      },
    ],
  },
];

const TEAM_NAME = "צוות הדגמה";
const TEAM_ACTIONS = [
  "upload",
  "view_datasets",
  "update_table",
  "edit_catalog_schema",
  "manage_cubes",
  "publish",
  "manage_permissions",
];

// --- API client ------------------------------------------------------------

const BASE = (process.env.APP_URL ?? "http://localhost:3000").replace(
  /\/+$/,
  "",
);
let cookie = "";

type Versioned = { id: string; row_version: number };

async function api<T>(
  method: string,
  urlPath: string,
  options: { body?: unknown; ifMatch?: number } = {},
): Promise<T> {
  const headers: Record<string, string> = { cookie };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (options.ifMatch !== undefined)
    headers["if-match"] = `"${options.ifMatch}"`;
  const response = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${method} ${urlPath} → ${response.status}: ${text}`);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

async function login(): Promise<string> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required");
  }
  let response: Response;
  try {
    response = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    throw new Error(`App not reachable at ${BASE} — run \`pnpm dev\` first`);
  }
  if (!response.ok) {
    throw new Error(
      `Login failed (${response.status}) — run \`pnpm seed-admin\` first`,
    );
  }
  cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
  const me = await api<{ id: string }>("GET", "/api/auth/me");
  return me.id;
}

// --- field library ---------------------------------------------------------

type FieldDefinition = Versioned & { key: string; status: string };

const definitions = new Map<string, FieldDefinition>();

async function loadDefinitions(): Promise<void> {
  const list = await api<{ items: FieldDefinition[] }>(
    "GET",
    "/api/field-definitions",
  );
  for (const item of list.items) definitions.set(item.key, item);
}

/** An approved library field for `key`, created (for this catalog) if missing. */
async function approvedDefinition(
  key: string,
  label: string,
  catalogId: string,
): Promise<string> {
  let definition = definitions.get(key);
  if (!definition) {
    definition = await api<FieldDefinition>("POST", "/api/field-definitions", {
      body: { key, label_he: label, proposed_for_catalog_id: catalogId },
    });
  }
  if (definition.status === "proposed") {
    definition = await api<FieldDefinition>(
      "POST",
      `/api/field-definitions/${definition.id}/approve`,
      { ifMatch: definition.row_version },
    );
  }
  if (definition.status !== "approved") {
    throw new Error(`Field "${key}" is ${definition.status}, not approved`);
  }
  definitions.set(key, definition);
  return definition.id;
}

// --- standard --------------------------------------------------------------

type Counts = { fields: number; values: number; nodes: number };

async function createField(input: {
  catalogId: string;
  tableId: string;
  key: string;
  label: string;
  type: DataType;
  sortOrder: number;
  options: boolean;
  parentFieldId?: string;
}): Promise<string> {
  const field = await api<Versioned>(
    "POST",
    `/api/catalogs/${input.catalogId}/fields`,
    {
      body: {
        field_definition_id: await approvedDefinition(
          input.key,
          input.label,
          input.catalogId,
        ),
        catalog_table_id: input.tableId,
        data_type: input.type,
        fill_mode: input.options ? "options" : "manual",
        sort_order: input.sortOrder,
        parent_field_id: input.parentFieldId ?? null,
      },
    },
  );
  return field.id;
}

type TableRef = { catalogId: string; tableId: string };
type FieldRef = { catalogId: string; fieldId: string };

async function createValue(
  { catalogId, fieldId }: FieldRef,
  code: string,
  label: string,
): Promise<string> {
  const value = await api<Versioned>(
    "POST",
    `/api/catalogs/${catalogId}/fields/${fieldId}/values`,
    { body: { code, label_he: label } },
  );
  return value.id;
}

async function createNode(
  { catalogId, fieldId }: FieldRef,
  node: { valueId: string; parentNodeId: string | null; sortOrder: number },
): Promise<string> {
  const created = await api<Versioned>(
    "POST",
    `/api/catalogs/${catalogId}/fields/${fieldId}/nodes`,
    {
      body: {
        value_id: node.valueId,
        parent_node_id: node.parentNodeId,
        sort_order: node.sortOrder,
      },
    },
  );
  return created.id;
}

async function seedHierarchy(
  { catalogId, tableId }: TableRef,
  table: TableSpec,
  counts: Counts,
): Promise<void> {
  // One field per level, each the child of the level above.
  const fieldIds: string[] = [];
  for (const [depth, level] of table.hierarchy.entries()) {
    fieldIds.push(
      await createField({
        catalogId,
        tableId,
        key: level.key,
        label: level.label,
        type: "text",
        sortOrder: depth + 1,
        options: true,
        parentFieldId: fieldIds[depth - 1],
      }),
    );
    counts.fields += 1;
  }

  // A code is one value per field, even when it sits under several parents.
  const levels = fieldIds.map((fieldId) => ({
    field: { catalogId, fieldId },
    valueIds: new Map<string, string>(),
  }));
  const levelAt = (depth: number) => {
    const level = levels[depth];
    if (!level) {
      throw new Error(`${table.key}: tree is deeper than its hierarchy`);
    }
    return level;
  };
  const valueFor = async (depth: number, node: TreeNode): Promise<string> => {
    const level = levelAt(depth);
    const known = level.valueIds.get(node.code);
    if (known) return known;
    const id = await createValue(level.field, node.code, node.label);
    level.valueIds.set(node.code, id);
    counts.values += 1;
    return id;
  };

  const walk = async (
    nodes: TreeNode[],
    depth: number,
    parentNodeId: string | null,
  ): Promise<void> => {
    for (const [index, node] of nodes.entries()) {
      const valueId = await valueFor(depth, node);
      const nodeId = await createNode(levelAt(depth).field, {
        valueId,
        parentNodeId,
        sortOrder: index,
      });
      counts.nodes += 1;
      if (node.children?.length) await walk(node.children, depth + 1, nodeId);
    }
  };
  await walk(table.tree, 0, null);
}

async function seedPlainFields(
  { catalogId, tableId }: TableRef,
  table: TableSpec,
  counts: Counts,
): Promise<void> {
  for (const [index, spec] of table.fields.entries()) {
    const fieldId = await createField({
      catalogId,
      tableId,
      key: spec.key,
      label: spec.label,
      type: spec.type,
      sortOrder: table.hierarchy.length + index + 1,
      options: spec.options !== undefined,
    });
    counts.fields += 1;
    for (const [sort, [code, label]] of (spec.options ?? []).entries()) {
      const field = { catalogId, fieldId };
      const valueId = await createValue(field, code, label);
      await createNode(field, { valueId, parentNodeId: null, sortOrder: sort });
      counts.values += 1;
      counts.nodes += 1;
    }
  }
}

async function seedCatalog(
  spec: CatalogSpec,
  existing: Map<string, string>,
): Promise<string> {
  const found = existing.get(spec.key);
  if (found) {
    console.log(`= ${spec.displayName} (${spec.key}) already exists — skipped`);
    return found;
  }
  const catalog = await api<Versioned>("POST", "/api/catalogs", {
    body: {
      key: spec.key,
      alias: spec.alias,
      display_name: spec.displayName,
      description: spec.description,
    },
  });
  console.log(`+ ${spec.displayName} (${spec.key})`);

  for (const table of spec.tables) {
    const created = await api<Versioned>(
      "POST",
      `/api/catalogs/${catalog.id}/tables`,
      {
        body: {
          key: table.key,
          alias: table.alias,
          display_name: table.displayName,
        },
      },
    );
    const counts: Counts = { fields: 0, values: 0, nodes: 0 };
    const ref = { catalogId: catalog.id, tableId: created.id };
    await seedHierarchy(ref, table, counts);
    await seedPlainFields(ref, table, counts);
    const levels = table.hierarchy.map((level) => level.label).join(" ← ");
    console.log(
      `    + ${table.displayName} (${table.key}): ${counts.fields} fields, ` +
        `${counts.values} values, ${counts.nodes} nodes · hierarchy: ${levels}`,
    );
  }
  return catalog.id;
}

// --- team ------------------------------------------------------------------

async function seedTeam(userId: string, catalogIds: string[]): Promise<void> {
  const teams = await api<{ items: { id: string; name: string }[] }>(
    "GET",
    "/api/teams",
  );
  const team =
    teams.items.find((item) => item.name === TEAM_NAME) ??
    (await api<{ id: string }>("POST", "/api/teams", {
      body: { name: TEAM_NAME },
    }));
  for (const catalogId of catalogIds) {
    await api("PUT", `/api/teams/${team.id}/catalogs/${catalogId}`);
  }
  await api("PUT", `/api/teams/${team.id}/members/${userId}`, { body: {} });
  for (const action of TEAM_ACTIONS) {
    await api("PUT", `/api/teams/${team.id}/members/${userId}/permissions`, {
      body: { action },
    });
  }
  console.log(`+ ${TEAM_NAME}: both catalogs, admin with every permission`);
}

// --- main ------------------------------------------------------------------

async function main(): Promise<void> {
  const userId = await login();
  await loadDefinitions();

  const catalogs = await api<{
    items: { id: string; key: string; is_active: boolean }[];
  }>("GET", "/api/catalogs");
  const existing = new Map(
    catalogs.items
      .filter((item) => item.is_active)
      .map((item) => [item.key, item.id]),
  );

  const catalogIds: string[] = [];
  for (const spec of CATALOGS) {
    catalogIds.push(await seedCatalog(spec, existing));
  }
  await seedTeam(userId, catalogIds);
  console.log("[seed-demo] done");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
