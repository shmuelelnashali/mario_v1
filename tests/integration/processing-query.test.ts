// Real work PG. Skips without a DSN. Builds a raw/work table pair shaped like an
// imported Dataset, so it exercises the same working-view queries the Dataset
// endpoints run (the service only adds Dataset → pair + authz).
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeWorkPool, getWorkDb } from "@/core/db/work";
import { ValidationError } from "@/core/errors";
import {
  dropStagingTables,
  seedEnrichmentRows,
  type StagingPair,
} from "@/core/physical";
import { createEnrichmentTableSql } from "@/core/physical/staging-sql";
import type { FilterModel, SelectionRound } from "@/core/query";
import {
  countSelection,
  findRows,
  locateRow,
} from "@/modules/datasets/repository";
import type { RowsWindow } from "@/modules/datasets/repository";

const hasDatabase = Boolean(process.env.WORK_DATABASE_URL);

const ROWS = 10_000;

const demoPair: StagingPair = {
  rawTable: "stg_raw_itquery",
  enrichmentTable: "stg_enr_itquery",
};

async function createPair(): Promise<void> {
  await dropStagingTables([demoPair.enrichmentTable, demoPair.rawTable]);
  const db = getWorkDb();
  await db.execute(
    sql.raw(
      `CREATE TABLE ${demoPair.rawTable} (mario_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), mario_row_no bigint NOT NULL, name text, city text, category text, area integer, population integer)`,
    ),
  );
  await db.execute(
    sql.raw(`INSERT INTO ${demoPair.rawTable} (mario_row_no, name, city, category, area, population)
      SELECT n, 'Item ' || n, (ARRAY['North','South','East','West'])[1 + n % 4],
             (ARRAY['A','B','C'])[1 + n % 3], n % 1000, n
      FROM generate_series(1, ${ROWS}) AS n`),
  );
  await db.execute(
    createEnrichmentTableSql({
      physicalName: demoPair.enrichmentTable,
      rawPhysicalName: demoPair.rawTable,
      columns: [
        { name: "tag", pgType: "text", nullable: true },
        { name: "notes", pgType: "text", nullable: true },
        { name: "score", pgType: "integer", nullable: true },
      ],
    }),
  );
  await seedEnrichmentRows({
    rawPhysicalName: demoPair.rawTable,
    enrichmentPhysicalName: demoPair.enrichmentTable,
    refIdPrefix: "it-query",
  });
}

function window(
  filterModel: FilterModel,
  offset = 0,
  after: string | null = null,
): RowsWindow {
  return {
    offset,
    limit: 100,
    filterModel,
    areaId: null,
    after,
    includeTotal: true,
    selection: [],
  };
}

/** The first page under a filter, read with a selection in place. */
function selectedWindow(
  filterModel: FilterModel,
  selection: SelectionRound[],
): RowsWindow {
  return { ...window(filterModel), selection };
}

/** The filter on screen, with no area drawn. */
function view(filterModel: FilterModel) {
  return { filterModel, areaId: null };
}

const northFilter: FilterModel = {
  city: { filterType: "text", type: "equals", filter: "north" },
};

const categoryA: FilterModel = {
  category: { filterType: "text", type: "equals", filter: "A" },
};

// Once for the file: both suites below share the pair and the work pool.
beforeAll(async () => {
  if (hasDatabase) await createPair();
});

afterAll(async () => {
  if (hasDatabase) {
    await dropStagingTables([demoPair.enrichmentTable, demoPair.rawTable]);
  }
  await closeWorkPool();
});

/** Rows a filter matches, as the summary counts them with nothing selected. */
async function matchingCount(filterModel: FilterModel): Promise<number> {
  return (await countSelection(demoPair, view(filterModel), [])).matching;
}

describe.skipIf(!hasDatabase)("processing rows query (work PG)", () => {
  it("returns the whole table without a filter", async () => {
    const page = await findRows(demoPair, "raw", window({}));

    expect(page.last_row).toBe(10_000);
    expect(page.rows).toHaveLength(100);
  });

  it("returns the same ids and total for both tables under a combined filter", async () => {
    const filterModel: FilterModel = {
      city: { filterType: "text", type: "equals", filter: "north" },
      area: { filterType: "number", type: "greaterThan", filter: 250 },
      score: { filterType: "number", type: "blank" },
    };
    const [raw, enrichment] = await Promise.all([
      findRows(demoPair, "raw", window(filterModel, 100)),
      findRows(demoPair, "enrichment", window(filterModel, 100)),
    ]);

    expect(raw.last_row).toBeGreaterThan(0);
    expect(enrichment.last_row).toBe(raw.last_row);
    expect(enrichment.rows.map((row) => row.mario_id)).toEqual(
      raw.rows.map((row) => row.mario_id),
    );
    expect(
      raw.rows.every((row) => row.city === "North" && Number(row.area) > 250),
    ).toBe(true);
  });

  it("filters the raw table through an enrichment column", async () => {
    const page = await findRows(
      demoPair,
      "raw",
      window({ tag: { filterType: "text", type: "notBlank" } }),
    );

    expect(page.last_row).toBe(0);
  });

  it("treats LIKE wildcards in user text literally", async () => {
    const page = await findRows(
      demoPair,
      "raw",
      window({ name: { filterType: "text", type: "contains", filter: "%" } }),
    );

    expect(page.last_row).toBe(0);
  });

  it("rejects a column outside the allow-list", async () => {
    await expect(
      findRows(
        demoPair,
        "raw",
        window({
          password: { filterType: "text", type: "equals", filter: "x" },
        }),
      ),
    ).rejects.toThrow(ValidationError);
  });

  it("leaves the total out unless asked for", async () => {
    const page = await findRows(demoPair, "raw", {
      ...window({}),
      includeTotal: false,
    });

    expect(page.last_row).toBeNull();
    expect(page.rows).toHaveLength(100);
  });

  it("reads the same page by keyset as by its offset", async () => {
    const before = await findRows(demoPair, "raw", window(northFilter, 200));
    const cursor = before.rows.at(-1)?.mario_cursor;
    if (!cursor) {
      throw new Error("test data too small");
    }

    const [byCursor, byOffset] = await Promise.all([
      findRows(demoPair, "raw", window(northFilter, 300, cursor)),
      findRows(demoPair, "raw", window(northFilter, 300)),
    ]);

    expect(byCursor.rows.map((row) => row.mario_id)).toEqual(
      byOffset.rows.map((row) => row.mario_id),
    );
    expect(byCursor.rows).toHaveLength(100);
  });

  it("keeps both tables aligned when paging by keyset", async () => {
    const first = await findRows(demoPair, "raw", window(northFilter));
    const cursor = first.rows.at(-1)?.mario_cursor ?? null;

    const [raw, enrichment] = await Promise.all([
      findRows(demoPair, "raw", window(northFilter, 100, cursor)),
      findRows(demoPair, "enrichment", window(northFilter, 100, cursor)),
    ]);

    expect(enrichment.rows.map((row) => row.mario_id)).toEqual(
      raw.rows.map((row) => row.mario_id),
    );
  });

  it("returns an empty page past the end", async () => {
    const page = await findRows(demoPair, "raw", window({}, 50_000));

    expect(page.rows).toEqual([]);
  });

  it("locates a row, and its cursor opens the page that holds it", async () => {
    const page = await findRows(demoPair, "raw", window(northFilter, 300));
    const target = page.rows[42];
    if (!target) {
      throw new Error("test data too small");
    }

    const position = await locateRow(demoPair, {
      marioId: target.mario_id,
      filterModel: northFilter,
      areaId: null,
      pageSize: 100,
    });
    const opened = await findRows(
      demoPair,
      "raw",
      window(northFilter, 300, position?.pageCursor ?? null),
    );

    expect(position?.rowIndex).toBe(342);
    expect(opened.rows[42]?.mario_id).toBe(target.mario_id);
  });

  it("gives no cursor for a row on the first page", async () => {
    const page = await findRows(demoPair, "raw", window(northFilter));
    const target = page.rows[10];
    if (!target) {
      throw new Error("test data too small");
    }

    const position = await locateRow(demoPair, {
      marioId: target.mario_id,
      filterModel: northFilter,
      areaId: null,
      pageSize: 100,
    });

    expect(position).toEqual({
      rowIndex: 10,
      pageCursor: null,
      rowId: target.row_id,
    });
  });

  it("answers null for a row the filter hides", async () => {
    const [north] = (await findRows(demoPair, "raw", window(northFilter))).rows;
    if (!north) {
      throw new Error("test data has no north row");
    }

    const position = await locateRow(demoPair, {
      marioId: north.mario_id,
      filterModel: {
        city: { filterType: "text", type: "equals", filter: "south" },
      },
      areaId: null,
      pageSize: 100,
    });

    expect(position).toBeNull();
  });

  it("answers null for an id no row has", async () => {
    const position = await locateRow(demoPair, {
      marioId: "00000000-0000-0000-0000-000000000000",
      filterModel: {},
      areaId: null,
      pageSize: 100,
    });

    expect(position).toBeNull();
  });
});

describe.skipIf(!hasDatabase)("row selection (work PG)", () => {
  const selectNorth: SelectionRound = { op: "add", filter_model: northFilter };

  it("selects nothing with an empty log", async () => {
    const page = await findRows(demoPair, "raw", window({}));
    const summary = await countSelection(demoPair, view({}), []);

    expect(page.rows.every((row) => row.mario_selected === false)).toBe(true);
    expect(summary).toEqual({
      selected: 0,
      selected_matching: 0,
      matching: 10_000,
    });
  });

  it("keeps a filter's selection when the filter is cleared", async () => {
    const north = await matchingCount(northFilter);
    const summary = await countSelection(demoPair, view({}), [selectNorth]);

    // The POC's bug: the filtered rows, not every row, stay selected.
    expect(summary).toEqual({
      selected: north,
      selected_matching: north,
      matching: 10_000,
    });
  });

  it("marks exactly the selected rows on a page", async () => {
    const page = await findRows(
      demoPair,
      "enrichment",
      selectedWindow({}, [selectNorth]),
    );
    const raw = await findRows(demoPair, "raw", window({}));
    const cityOf = new Map(raw.rows.map((row) => [row.mario_id, row.city]));

    for (const row of page.rows) {
      expect(row.mario_selected).toBe(cityOf.get(row.mario_id) === "North");
    }
  });

  it("accumulates rounds under different filters as a union", async () => {
    const [north, a, both] = await Promise.all([
      matchingCount(northFilter),
      matchingCount(categoryA),
      matchingCount({ ...northFilter, ...categoryA }),
    ]);
    const summary = await countSelection(demoPair, view({}), [
      selectNorth,
      { op: "add", filter_model: categoryA },
    ]);

    expect(summary.selected).toBe(north + a - both);
  });

  it("takes one filter's share back out, leaving the other round", async () => {
    const [north, both] = await Promise.all([
      matchingCount(northFilter),
      matchingCount({ ...northFilter, ...categoryA }),
    ]);
    const summary = await countSelection(demoPair, view(northFilter), [
      selectNorth,
      { op: "sub", filter_model: categoryA },
    ]);

    expect(summary.selected).toBe(north - both);
    expect(summary.selected_matching).toBe(north - both);
  });

  it("unticks one row of a filter round, and ticks it back", async () => {
    const [first] = (await findRows(demoPair, "raw", window(northFilter))).rows;
    const id = first?.row_id ?? "";
    const north = await matchingCount(northFilter);

    const unticked = await countSelection(demoPair, view({}), [
      selectNorth,
      { op: "sub", ids: [id] },
    ]);
    const reticked = await countSelection(demoPair, view({}), [
      selectNorth,
      { op: "sub", ids: [id] },
      { op: "add", ids: [id] },
    ]);

    expect(unticked.selected).toBe(north - 1);
    expect(reticked.selected).toBe(north);
  });

  it("does not drop rows a sub round over an all-NULL column never covers", async () => {
    // Every work `notes` cell is NULL: `notes contains x` is
    // NULL for every row, and without COALESCE `acc AND NOT NULL` would
    // unselect all of them.
    const north = await matchingCount(northFilter);
    const summary = await countSelection(demoPair, view({}), [
      selectNorth,
      {
        op: "sub",
        filter_model: {
          notes: { filterType: "text", type: "contains", filter: "x" },
        },
      },
    ]);

    expect(summary.selected).toBe(north);
  });
});
