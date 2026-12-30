// Real work PG. Skips without a DSN. Builds a raw/work pair, selects rows by
// a filter round and by ids, and writes one value into all of them the way
// a selection edit does: only selected, unsent rows change, the hierarchy
// columns follow per group, and a selection of another size writes nothing.
import { sql } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { closeWorkPool, getWorkDb } from "@/core/db/work";
import {
  dropStagingTables,
  seedEnrichmentRows,
  type StagingPair,
  type WorkGroupPatch,
} from "@/core/physical";
import { createEnrichmentTableSql } from "@/core/physical/staging-sql";
import type { SelectionRound } from "@/core/query";
import {
  countSelectedRows,
  editSelectedRows,
  listSelectedUnassignedRows,
} from "@/modules/datasets/repository";
import { assignSelectionByHierarchy } from "@/modules/datasets/service/infer-target";
import type { DatasetRowsContext } from "@/modules/datasets/service/rows-context";
import { editSelectionTarget } from "@/modules/datasets/service/target-cell";
import { rerunRulesForRows } from "@/modules/rules/public";
import type * as RulesPublic from "@/modules/rules/public";

// The suggestion runs need a real Dataset in the manage DB; here only the
// call itself matters.
vi.mock("@/modules/rules/public", async (importOriginal) => ({
  ...(await importOriginal<typeof RulesPublic>()),
  rerunRulesForRows: vi.fn(),
}));
// Every table id names a table of the catalog (the manage DB is not needed).
vi.mock("@/modules/catalog/public", () => ({
  getCatalogTable: vi.fn((_catalogId: string, tableId: string) =>
    Promise.resolve({ id: tableId }),
  ),
}));

const hasDatabase = Boolean(process.env.WORK_DATABASE_URL);

const pair: StagingPair = {
  rawTable: "stg_raw_itedit",
  enrichmentTable: "stg_enr_itedit",
};

const ROWS = [
  { id: "2b3c4d5e-0000-4000-8000-000000000001", city: "North" },
  { id: "2b3c4d5e-0000-4000-8000-000000000002", city: "North" },
  { id: "2b3c4d5e-0000-4000-8000-000000000003", city: "North" },
  { id: "2b3c4d5e-0000-4000-8000-000000000004", city: "South" },
];

const table = () => sql.identifier(pair.enrichmentTable);

async function createPair(): Promise<void> {
  await dropStagingTables([pair.enrichmentTable, pair.rawTable]);
  const db = getWorkDb();
  await db.execute(
    sql.raw(
      `CREATE TABLE ${pair.rawTable} (mario_id uuid PRIMARY KEY, mario_row_no bigint NOT NULL, city text, geom geometry(Geometry, 4326))`,
    ),
  );
  for (const [index, row] of ROWS.entries()) {
    await db.execute(
      sql`INSERT INTO ${sql.identifier(pair.rawTable)} (mario_id, mario_row_no, city) VALUES (${row.id}::uuid, ${index + 1}, ${row.city})`,
    );
  }
  await db.execute(
    createEnrichmentTableSql({
      physicalName: pair.enrichmentTable,
      rawPhysicalName: pair.rawTable,
      columns: [
        { name: "kind", pgType: "text", nullable: true },
        { name: "note", pgType: "text", nullable: true },
      ],
    }),
  );
  await seedEnrichmentRows({
    rawPhysicalName: pair.rawTable,
    enrichmentPhysicalName: pair.enrichmentTable,
    refIdPrefix: "it-edit",
  });
}

type StoredRow = {
  mario_id: string;
  kind: string | null;
  note: string | null;
  row_version: number;
};

async function readRows(): Promise<StoredRow[]> {
  const result = await getWorkDb().execute<StoredRow>(
    sql`SELECT mario_id::text AS mario_id, kind, note, row_version FROM ${table()} ORDER BY mario_id`,
  );
  return result.rows;
}

async function rowIdOf(marioId: string): Promise<string> {
  const result = await getWorkDb().execute<{ row_id: string }>(
    sql`SELECT row_id FROM ${table()} WHERE mario_id = ${marioId}::uuid`,
  );
  const rowId = result.rows[0]?.row_id;
  if (!rowId) throw new Error(`no work row for ${marioId}`);
  return rowId;
}

/** The rows a filter on the raw `city` column matches, as one round. */
const cityRound = (city: string): SelectionRound => ({
  op: "add",
  filter_model: {
    city: { filterType: "text", type: "equals", filter: city },
  },
  area_id: null,
});

/** `note := value` for every group, keeping the planner out of the test. */
const setNote =
  (value: string) =>
  (groups: Parameters<Parameters<typeof editSelectedRows>[1]["plan"]>[0]) =>
    groups.map((group): WorkGroupPatch => ({ group, patch: { note: value } }));

describe.skipIf(!hasDatabase)("selection edit (work PG)", () => {
  beforeAll(async () => {
    await createPair();
  }, 60_000);

  beforeEach(async () => {
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET kind = NULL, note = NULL, sent_at = NULL, target_table_id = NULL, row_version = 1`,
    );
  });

  afterAll(async () => {
    await dropStagingTables([pair.enrichmentTable, pair.rawTable]);
    await closeWorkPool();
  });

  it("writes the value into every row a filter round selected, and no other", async () => {
    const outcome = await editSelectedRows(pair, {
      stages: ["draft"],
      rounds: [cityRound("North")],
      expectedSelected: 3,
      matchKeys: [],
      plan: setNote("checked"),
    });

    expect(outcome).toMatchObject({ status: "done", selected: 3 });
    // The ids of the rows written: what validation re-checks afterwards.
    expect(outcome.status === "done" && outcome.changedRowIds).toHaveLength(3);
    expect((await readRows()).map((row) => row.note)).toEqual([
      "checked",
      "checked",
      "checked",
      null,
    ]);
  });

  it("reports the share written until the whole selection is done", async () => {
    const shares: number[] = [];

    await editSelectedRows(pair, {
      stages: ["draft"],
      rounds: [cityRound("North")],
      expectedSelected: 3,
      matchKeys: [],
      plan: setNote("checked"),
      onProgress: (share) => {
        shares.push(share);
        return Promise.resolve();
      },
    });

    expect(shares.at(-1)).toBe(1);
  });

  it("writes nothing when a progress report stops the edit midway", async () => {
    const edit = editSelectedRows(pair, {
      stages: ["draft"],
      rounds: [cityRound("North")],
      expectedSelected: 3,
      matchKeys: [],
      plan: setNote("checked"),
      onProgress: () => Promise.reject(new Error("cancelled")),
    });

    await expect(edit).rejects.toThrow("cancelled");
    expect((await readRows()).every((row) => row.note === null)).toBe(true);
  });

  it("writes nothing when the selection is not the size the user confirmed", async () => {
    const outcome = await editSelectedRows(pair, {
      stages: ["draft"],
      rounds: [cityRound("North")],
      expectedSelected: 2,
      matchKeys: [],
      plan: setNote("checked"),
    });

    expect(outcome).toEqual({ status: "stale", selected: 3 });
    expect((await readRows()).every((row) => row.note === null)).toBe(true);
  });

  it("gives each group of rows its own patch", async () => {
    const [first, second] = ROWS;
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET kind = CASE WHEN mario_id = ${first?.id}::uuid THEN 'A' ELSE 'B' END`,
    );

    await editSelectedRows(pair, {
      stages: ["draft"],
      rounds: [cityRound("North")],
      expectedSelected: 3,
      matchKeys: ["kind"],
      plan: (groups) =>
        groups.map((group) => ({
          group,
          patch: { note: `was ${group.fields.kind ?? "none"}` },
        })),
    });

    const notes = await readRows();
    expect(notes.find((row) => row.mario_id === first?.id)?.note).toBe("was A");
    expect(notes.find((row) => row.mario_id === second?.id)?.note).toBe(
      "was B",
    );
  });

  it("skips sent rows and rows that already hold the value", async () => {
    const [first, second, third] = ROWS;
    const ids = await Promise.all(
      [first, second, third].map((row) => rowIdOf(row?.id ?? "")),
    );
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET target_table_id = 'CTB-1', sent_at = now() WHERE mario_id = ${first?.id}::uuid`,
    );
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET note = 'checked' WHERE mario_id = ${second?.id}::uuid`,
    );

    const outcome = await editSelectedRows(pair, {
      stages: ["draft"],
      rounds: [{ op: "add", ids }],
      expectedSelected: 3,
      matchKeys: [],
      plan: setNote("checked"),
    });

    expect(outcome).toEqual({
      status: "done",
      selected: 3,
      changedRowIds: [ids[2]],
    });
    const third_ = (await readRows()).find((row) => row.mario_id === third?.id);
    expect(third_).toMatchObject({ note: "checked", row_version: 2 });
  });

  it("lists the selected rows still to assign, page by page", async () => {
    const [first, second, third] = ROWS;
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET target_table_id = 'CTB-1' WHERE mario_id = ${first?.id}::uuid`,
    );
    const page = (afterRowId: string | null) =>
      listSelectedUnassignedRows(pair, {
        rounds: [cityRound("North")],
        fieldKeys: ["kind"],
        afterRowId,
        limit: 1,
      });

    const firstPage = await page(null);
    const secondPage = await page(firstPage[0]?.row_id ?? null);
    const thirdPage = await page(secondPage[0]?.row_id ?? null);

    // North minus the assigned row; South is not selected.
    const listed = [...firstPage, ...secondPage].map((row) => row.mario_id);
    expect(listed.sort()).toEqual([second?.id, third?.id].sort());
    expect(thirdPage).toEqual([]);
    expect(firstPage[0]?.fields).toEqual({ kind: null });
  });

  it("assigns the selected rows by the table of their top hierarchy value", async () => {
    const [first, second, third] = ROWS;
    await getWorkDb().execute(
      sql`UPDATE ${table()} SET kind = CASE WHEN mario_id = ${third?.id}::uuid THEN 'nope' ELSE 'A' END`,
    );
    // kind is the top of the kind → note hierarchy; "A" belongs to CTB-1.
    const ctx = {
      dataset: { id: "DST-IT" },
      workTable: pair.enrichmentTable,
      raw: { rawTable: pair.rawTable, columns: [] },
      fieldKeys: ["kind", "note"],
      identityByTable: new Map<string, string>(),
      fieldMetas: [],
      trees: [
        {
          tableId: "CTB-1",
          fields: [
            { fieldKey: "kind", parentFieldKey: null },
            { fieldKey: "note", parentFieldKey: "kind" },
          ],
          edges: [
            {
              fieldKey: "kind",
              code: "A",
              parentFieldKey: "",
              parentCode: "",
              sortOrder: 0,
            },
          ],
        },
      ],
    } as unknown as DatasetRowsContext;

    const assigned = await assignSelectionByHierarchy({
      ctx,
      pair,
      rounds: [cityRound("North")],
    });

    const targets = await getWorkDb().execute<{
      mario_id: string;
      target_table_id: string | null;
    }>(sql`SELECT mario_id::text AS mario_id, target_table_id FROM ${table()}`);
    const targetOf = (id: string | undefined) =>
      targets.rows.find((row) => row.mario_id === id)?.target_table_id;
    expect(targetOf(first?.id)).toBe("CTB-1");
    expect(targetOf(second?.id)).toBe("CTB-1");
    // Its top value names no table.
    expect(targetOf(third?.id)).toBeNull();
    // South has the same top value but is not selected.
    expect(targetOf(ROWS[3]?.id)).toBeNull();
    expect(assigned).toHaveLength(2);
    expect(rerunRulesForRows).toHaveBeenCalledWith({
      datasetId: "DST-IT",
      rowIds: assigned,
    });
  });

  describe("moving the selection to a target table", () => {
    // No hierarchy: moving a row only sets its table.
    const ctx = {
      catalogId: "CAT-IT",
      stages: ["draft"],
      dataset: { id: "DST-IT" },
      workTable: pair.enrichmentTable,
      raw: { rawTable: pair.rawTable, columns: [] },
      fieldKeys: ["kind", "note"],
      identityByTable: new Map<string, string>(),
      fieldMetas: [],
      trees: [],
      // No validation rules: moved rows are re-checked against none.
      snapshot: {
        version: 1,
        catalog_id: "CAT-IT",
        tables: [],
        fields: [],
        values: [],
        nodes: [],
        table_routes: [],
        field_rules: [],
        rules: [],
        views: [],
      },
    } as unknown as DatasetRowsContext;

    async function targets(): Promise<Map<string, string | null>> {
      const result = await getWorkDb().execute<{
        mario_id: string;
        target_table_id: string | null;
      }>(
        sql`SELECT mario_id::text AS mario_id, target_table_id FROM ${table()}`,
      );
      return new Map(
        result.rows.map((row) => [row.mario_id, row.target_table_id]),
      );
    }

    it("counts the rows a selection holds", async () => {
      const count = await countSelectedRows(pair, [cityRound("North")]);

      expect(count).toBe(3);
    });

    it("moves every selected, unsent row to the table, and no other", async () => {
      const [first, second, third, south] = ROWS;
      await getWorkDb().execute(
        sql`UPDATE ${table()} SET target_table_id = 'CTB-1', sent_at = now() WHERE mario_id = ${third?.id}::uuid`,
      );

      const result = await editSelectionTarget({
        ctx,
        pair,
        rounds: [cityRound("North")],
        body: {
          field_key: "target_table_id",
          value: "CTB-2",
          expected_selected: 3,
        },
      });

      const after = await targets();
      expect(after.get(first?.id ?? "")).toBe("CTB-2");
      expect(after.get(second?.id ?? "")).toBe("CTB-2");
      // Sent: it stays in its table.
      expect(after.get(third?.id ?? "")).toBe("CTB-1");
      expect(after.get(south?.id ?? "")).toBeNull();
      expect(result).toEqual({ changed: 2, skipped: 1 });
    });

    it("clears the table of every selected row when the value is empty", async () => {
      await getWorkDb().execute(
        sql`UPDATE ${table()} SET target_table_id = 'CTB-2'`,
      );

      const result = await editSelectionTarget({
        ctx,
        pair,
        rounds: [cityRound("South")],
        body: {
          field_key: "target_table_id",
          value: null,
          expected_selected: 1,
        },
      });

      const after = await targets();
      expect(after.get(ROWS[3]?.id ?? "")).toBeNull();
      expect(after.get(ROWS[0]?.id ?? "")).toBe("CTB-2");
      expect(result).toEqual({ changed: 1, skipped: 0 });
    });

    it("moves nothing when the selection is not the size the user confirmed", async () => {
      const move = editSelectionTarget({
        ctx,
        pair,
        rounds: [cityRound("North")],
        body: {
          field_key: "target_table_id",
          value: "CTB-2",
          expected_selected: 2,
        },
      });

      await expect(move).rejects.toThrow("not 2");
      const after = await targets();
      expect([...after.values()].every((target) => target === null)).toBe(true);
    });
  });
});
