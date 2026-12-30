// Real work PG. Skips without a DSN. Builds a raw/work pair whose rows belong
// to one target table, and runs the validation checks the way the app does:
// on rows after an edit (results stored, row_version untouched), the unique
// check across rows (an edit that ends a duplicate clears the other row too),
// and the whole-table "validate" run. The status column follows the results.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { closeWorkPool, getWorkDb } from "@/core/db/work";
import {
  dropStagingTables,
  seedEnrichmentRows,
  type StagingPair,
} from "@/core/physical";
import { createEnrichmentTableSql } from "@/core/physical/staging-sql";
import type { StandardSnapshot } from "@/modules/standards/public";
import { revalidateWorkRows, validateWorkTable } from "@/modules/rules/public";

const hasDatabase = Boolean(process.env.WORK_DATABASE_URL);

const TABLE_ID = "CTB-IT-VALIDATE";

const pair: StagingPair = {
  rawTable: "stg_raw_itvalid",
  enrichmentTable: "stg_enr_itvalid",
};

const MARIO_IDS = [
  "3c4d5e6f-0000-4000-8000-000000000001",
  "3c4d5e6f-0000-4000-8000-000000000002",
  "3c4d5e6f-0000-4000-8000-000000000003",
];

const FIELD_KEYS = ["floors", "code", "outline"];

/**
 * One table with: floors required + range ≤ 40, code unique (warning), and
 * outline, a geometry with no rules (the system check judges it).
 */
const snapshot = {
  version: 1,
  catalog_id: "CAT-IT",
  tables: [{ table_id: TABLE_ID, table_key: "buildings", name: "Buildings" }],
  fields: FIELD_KEYS.map((key, index) => ({
    table_key: "buildings",
    field_key: key,
    physical_name: key,
    data_type: { floors: "short", outline: "wkt" }[key] ?? "text",
    type_params: {},
    fill_mode: "manual",
    is_id: false,
    sort_order: index,
    parent_field_key: null,
    depth: 0,
  })),
  values: [],
  nodes: [],
  table_routes: [],
  views: [],
  rules: [
    ["RUL-REQ", "required"],
    ["RUL-RANGE", "range"],
    ["RUL-UNIQUE", "unique"],
  ].map(([id, checkType]) => ({
    id: id ?? "",
    name: id ?? "",
    description: null,
    action: "check",
    type: checkType ?? "",
    applicable_types: ["short", "text"],
    transform_key: null,
    default_params: {},
  })),
  field_rules: [
    {
      table_key: "buildings",
      field_key: "floors",
      rule_id: "RUL-REQ",
      action: "check",
      source_kind: null,
      severity: "error",
      params: {},
      conditions: [],
      rank: 0,
      write_mode: null,
      is_active: true,
    },
    {
      table_key: "buildings",
      field_key: "floors",
      rule_id: "RUL-RANGE",
      action: "check",
      source_kind: null,
      severity: "error",
      params: { max: 40 },
      conditions: [],
      rank: 0,
      write_mode: null,
      is_active: true,
    },
    {
      table_key: "buildings",
      field_key: "code",
      rule_id: "RUL-UNIQUE",
      action: "check",
      source_kind: null,
      severity: "warning",
      params: {},
      conditions: [],
      rank: 0,
      write_mode: null,
      is_active: true,
    },
  ],
} as unknown as StandardSnapshot;

const table = () => sql.identifier(pair.enrichmentTable);

async function createPair(): Promise<void> {
  await dropStagingTables([pair.enrichmentTable, pair.rawTable]);
  const db = getWorkDb();
  await db.execute(
    sql.raw(
      `CREATE TABLE ${pair.rawTable} (mario_id uuid PRIMARY KEY, mario_row_no bigint NOT NULL, kind text, geom geometry(Geometry, 4326))`,
    ),
  );
  for (const [index, id] of MARIO_IDS.entries()) {
    // Only the first row is a line: the route below sends lines to roads.
    const kind = index === 0 ? "line" : "polygon";
    await db.execute(
      sql`INSERT INTO ${sql.identifier(pair.rawTable)} (mario_id, mario_row_no, kind) VALUES (${id}::uuid, ${index + 1}, ${kind})`,
    );
  }
  await db.execute(
    createEnrichmentTableSql({
      physicalName: pair.enrichmentTable,
      rawPhysicalName: pair.rawTable,
      columns: FIELD_KEYS.map((name) => ({
        name,
        pgType: "text",
        nullable: true,
      })),
    }),
  );
  await seedEnrichmentRows({
    rawPhysicalName: pair.rawTable,
    enrichmentPhysicalName: pair.enrichmentTable,
    refIdPrefix: "it-valid",
  });
}

type Stored = {
  row_id: string;
  floors: string | null;
  code: string | null;
  row_version: number;
  validation_issues: Array<{ field: string; reason: string }> | null;
  validation_status: string | null;
};

async function readRows(): Promise<Stored[]> {
  const result = await getWorkDb().execute<Stored>(
    sql`SELECT row_id, floors, code, row_version, validation_issues, validation_status
        FROM ${table()} ORDER BY mario_id`,
  );
  return result.rows;
}

async function setValues(
  values: Array<{ floors: string | null; code: string | null }>,
): Promise<string[]> {
  const rows = await readRows();
  for (const [index, value] of values.entries()) {
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET floors = ${value.floors}, code = ${value.code}
          WHERE row_id = ${rows[index]?.row_id ?? ""}`,
    );
  }
  return rows.map((row) => row.row_id);
}

const scope = () => ({
  snapshot,
  workTable: pair.enrichmentTable,
  fieldKeys: FIELD_KEYS,
  raw: {
    rawTable: pair.rawTable,
    columns: [{ source_name: "kind", physical_name: "kind" }],
  },
});

/** The same catalog with a second table, "roads", that lines are routed to. */
const routedSnapshot = {
  ...snapshot,
  tables: [
    ...snapshot.tables,
    { table_id: "CTB-IT-ROADS", table_key: "roads", name: "Roads" },
  ],
  table_routes: [
    {
      table_key: "roads",
      name: "lines",
      conditions: [{ on: "raw:kind", op: "equals", value: "line" }],
      rank: 0,
      is_active: true,
    },
  ],
} as StandardSnapshot;

function reasons(row: Stored | undefined): string[] {
  return (row?.validation_issues ?? []).map((i) => `${i.field}:${i.reason}`);
}

describe.skipIf(!hasDatabase)("validation (work PG)", () => {
  beforeAll(async () => {
    await createPair();
  }, 60_000);

  beforeEach(async () => {
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET target_table_id = ${TABLE_ID},
            floors = NULL, code = NULL, outline = NULL, row_version = 1,
            validation_issues = NULL`,
    );
  });

  afterAll(async () => {
    await dropStagingTables([pair.enrichmentTable, pair.rawTable]);
    await closeWorkPool();
  });

  it("stores each edited row's failures without bumping row_version", async () => {
    const ids = await setValues([
      { floors: "55", code: "A" },
      { floors: "", code: "B" },
      { floors: "12", code: "C" },
    ]);

    const results = await revalidateWorkRows({ ...scope(), rowIds: ids });

    const rows = await readRows();
    expect(rows.map(reasons)).toEqual([
      ["floors:too_big"],
      ["floors:empty"],
      [],
    ]);
    expect(rows.map((row) => row.validation_status)).toEqual([
      "error",
      "error",
      "ok",
    ]);
    expect(rows.map((row) => row.row_version)).toEqual([1, 1, 1]);
    expect(results.get(ids[0] ?? "")?.[0]).toMatchObject({
      reason: "too_big",
      limit: 40,
      value: "55",
    });
  });

  it("checks unassigned rows against the catalog's checks, unique among themselves", async () => {
    const ids = await setValues([
      { floors: "", code: "X" },
      { floors: "2", code: "X" },
      { floors: "3", code: "X" },
    ]);
    // Rows 1 and 2 have no target table yet; row 3 stays in its table.
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET target_table_id = NULL
          WHERE row_id = ANY(${sql.param([ids[0] ?? "", ids[1] ?? ""])})`,
    );

    await revalidateWorkRows({ ...scope(), rowIds: ids });

    const rows = await readRows();
    expect(rows.map(reasons)).toEqual([
      ["floors:empty", "code:duplicate"],
      ["code:duplicate"],
      [],
    ]);
    expect(rows.map((row) => row.validation_status)).toEqual([
      "error",
      "warning",
      "ok",
    ]);
  });

  it("marks both rows of a duplicate, and clears the other when one is fixed", async () => {
    const ids = await setValues([
      { floors: "1", code: "X" },
      { floors: "1", code: "Y" },
      { floors: "1", code: "Z" },
    ]);
    await revalidateWorkRows({ ...scope(), rowIds: ids });
    // Row 2 takes row 1's code: only row 2 is edited, yet both are flagged.
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET code = 'X' WHERE row_id = ${ids[1] ?? ""}`,
    );
    await revalidateWorkRows({ ...scope(), rowIds: [ids[1] ?? ""] });

    let rows = await readRows();
    expect(rows.map(reasons)).toEqual([
      ["code:duplicate"],
      ["code:duplicate"],
      [],
    ]);
    expect(rows[0]?.validation_status).toBe("warning");

    // Fixing row 2 ends the duplicate on row 1 as well.
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET code = 'W' WHERE row_id = ${ids[1] ?? ""}`,
    );
    await revalidateWorkRows({ ...scope(), rowIds: [ids[1] ?? ""] });

    rows = await readRows();
    expect(rows.map(reasons)).toEqual([[], [], []]);
  });

  it("flags a value of the wrong type as a system error", async () => {
    const ids = await setValues([
      { floors: "many", code: "A" },
      { floors: "3", code: "B" },
      { floors: "3", code: "C" },
    ]);

    await revalidateWorkRows({ ...scope(), rowIds: ids });

    const rows = await readRows();
    expect(reasons(rows[0])).toEqual(["floors:bad_type", "floors:not_number"]);
    expect(rows[0]?.validation_status).toBe("error");
  });

  it("asks PostGIS about geometries: a self-crossing polygon fails, a sound one passes", async () => {
    const ids = await setValues([
      { floors: "3", code: "A" },
      { floors: "3", code: "B" },
      { floors: "3", code: "C" },
    ]);
    const outlines = [
      "POLYGON((0 0, 1 1, 1 0, 0 1, 0 0))",
      "POLYGON((0 0, 1 0, 1 1, 0 1, 0 0))",
      "POLYGON((0 0, 1",
    ];
    for (const [index, outline] of outlines.entries()) {
      await getWorkDb().execute(
        sql`UPDATE ${table()} SET outline = ${outline} WHERE row_id = ${ids[index] ?? ""}`,
      );
    }

    await revalidateWorkRows({ ...scope(), rowIds: ids });

    expect((await readRows()).map(reasons)).toEqual([
      ["outline:bad_geometry"],
      [],
      ["outline:bad_geometry"],
    ]);
  });

  it("warns, from the raw column, when a route points to another table", async () => {
    const ids = await setValues([
      { floors: "3", code: "A" },
      { floors: "3", code: "B" },
      { floors: "3", code: "C" },
    ]);

    await revalidateWorkRows({
      ...scope(),
      snapshot: routedSnapshot,
      rowIds: ids,
    });

    const rows = await readRows();
    // Row 1 is a line, kept in buildings by hand: warned, not moved.
    expect(rows.map(reasons)).toEqual([
      ["target_table_id:route_mismatch"],
      [],
      [],
    ]);
    expect(rows[0]?.validation_status).toBe("warning");
  });

  it("checks the whole table in the validate run and counts the outcome", async () => {
    await setValues([
      { floors: "99", code: "Q" },
      { floors: "3", code: "Q" },
      { floors: "3", code: "R" },
    ]);

    const result = await validateWorkTable(scope());

    expect(result).toEqual({
      kind: "validate",
      fingerprint: expect.stringMatching(/^[0-9a-f]{16}$/),
      checked: 3,
      errors: 1,
      warnings: 1,
      valid: 1,
      unassigned: 0,
    });
    expect((await readRows()).map(reasons)).toEqual([
      ["floors:too_big", "code:duplicate"],
      ["code:duplicate"],
      [],
    ]);
  });
});
