import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

import { loadWorkDatabaseUrl } from "@/core/config";
import { getManageDb } from "@/core/db/manage";
import { getOrCreatePool } from "@/core/db/pool";
import {
  catalogs,
  catalogTables,
  datasets,
  fieldDefinitions,
  physicalRegistry,
  tableFields,
  users,
} from "@/core/db/schema/manage";
import { createSystemId } from "@/core/ids";
import {
  createRawAndEnrichmentTables,
  dropStagingTables,
  loadRawRows,
  seedEnrichmentRows,
} from "@/core/physical";
import { listTableFieldsByColumn } from "@/modules/standards/public";
import {
  deleteDatasetColumnMappings,
  listColumnMappings,
} from "@/modules/rules/repository";
import { executeColumnFill } from "@/modules/rules/service/runs/column-fill";
import { applyColumnMappingsToRows } from "@/modules/rules/service/runs/mapping-fill";

const RAW_COLUMNS = ["f_1", "f_2"].map((name) => ({
  source_name: name.toUpperCase(),
  physical_name: name,
  pg_type: "text",
}));

async function* sourceRows(rows: string[][]): AsyncGenerator<string[]> {
  yield* await Promise.resolve(rows);
}

describe("column fill from a raw column", () => {
  const userId = createSystemId("USR");
  const catalogId = createSystemId("CAT");
  const tableId = createSystemId("CTB");
  const defId = createSystemId("FLD");
  const fieldId = createSystemId("TFD");
  const datasetId = createSystemId("DST");
  const fieldKey = `nm_${defId.slice(-8).toLowerCase()}`;
  let rawTable = "";
  let workTable = "";
  let workPool: ReturnType<typeof getOrCreatePool>;

  /** The field's value per raw f_1, in the order the rows were loaded. */
  async function cells(): Promise<Record<string, string | null>> {
    const { rows } = await workPool.query<{
      f_1: string | null;
      value: string | null;
    }>(
      `SELECT r.f_1, w."${fieldKey}" AS value
         FROM "${workTable}" w JOIN "${rawTable}" r ON r.mario_id = w.mario_id`,
    );
    return Object.fromEntries(rows.map((row) => [row.f_1 ?? "", row.value]));
  }

  async function fill(
    rawColumn: string,
    writeMode: "only_empty" | "overwrite",
    shouldFillUnassigned = true,
  ) {
    const source = RAW_COLUMNS.find(
      (column) => column.physical_name === rawColumn,
    );
    if (!source) throw new Error(`no raw column ${rawColumn}`);
    const fields = await listTableFieldsByColumn(catalogId, fieldKey);
    return executeColumnFill({
      datasetId,
      plan: {
        fieldKey,
        source,
        writeMode,
        fieldsByTable: new Map(
          fields.map((field) => [field.catalog_table_id, field]),
        ),
        shouldFillUnassigned,
      },
    });
  }

  /** Every row back to unassigned, with the field empty. */
  async function resetRows(): Promise<void> {
    await workPool.query(
      `UPDATE "${workTable}" SET "${fieldKey}" = NULL, target_table_id = NULL`,
    );
  }

  /** Assign the row of the given raw f_1 to the table; returns its row id. */
  async function assign(f1: string): Promise<string> {
    const { rows } = await workPool.query<{ row_id: string }>(
      `UPDATE "${workTable}" w SET target_table_id = $1
         FROM "${rawTable}" r
         WHERE r.mario_id = w.mario_id AND r.f_1 = $2
         RETURNING w.row_id`,
      [tableId, f1],
    );
    const rowId = rows[0]?.row_id;
    if (!rowId) throw new Error(`no row for ${f1}`);
    return rowId;
  }
  beforeAll(async () => {
    const manage = getManageDb();
    workPool = getOrCreatePool("workPool", loadWorkDatabaseUrl());
    await manage.insert(users).values({
      id: userId,
      email: `it-fill-${userId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT fill",
      isSuperAdmin: true,
    });
    await manage.insert(catalogs).values({
      id: catalogId,
      key: `it-fill-${catalogId}`,
      displayName: `it-fill-${catalogId}`,
      alias: `it-fill-${catalogId}`,
    });
    await manage.insert(catalogTables).values({
      id: tableId,
      catalogId,
      key: "buildings",
      displayName: "buildings",
      alias: "buildings",
    });
    await manage.insert(fieldDefinitions).values({
      id: defId,
      key: fieldKey,
      labelHe: "שם",
      status: "approved",
      proposedBy: userId,
      isSystem: false,
      decidedBy: userId,
      decidedAt: new Date(),
    });
    await manage.insert(tableFields).values({
      id: fieldId,
      catalogId,
      catalogTableId: tableId,
      fieldDefinitionId: defId,
      dataType: "text",
      typeParams: {},
      physicalName: fieldKey,
      fillMode: "raw_column",
      isId: false,
      sortOrder: 0,
    });

    const rawColumns = RAW_COLUMNS.map((column) => ({
      physicalName: column.physical_name,
      pgType: column.pg_type,
      nullable: true,
    }));
    const pair = await createRawAndEnrichmentTables({
      suffix: createSystemId("TBL").replaceAll("-", "").slice(-16),
      rawColumns,
      enrichmentColumns: [
        { physicalName: fieldKey, pgType: "text", nullable: true },
      ],
    });
    rawTable = pair.rawPhysicalName;
    workTable = pair.enrichmentPhysicalName;
    await loadRawRows({
      physicalName: rawTable,
      sourceColumns: RAW_COLUMNS.map((column) => column.physical_name),
      columns: rawColumns,
      rows: sourceRows([
        ["empty", "x"],
        ["spaces", ""],
        ["filled", "z"],
      ]),
    });
    await seedEnrichmentRows({
      rawPhysicalName: rawTable,
      enrichmentPhysicalName: workTable,
      refIdPrefix: datasetId,
    });
    await manage.insert(datasets).values({
      id: datasetId,
      catalogId,
      name: `it-fill-${datasetId}`,
      rawColumns: RAW_COLUMNS,
      workColumns: [{ name: fieldKey }],
      createdBy: userId,
    });
    await manage.insert(physicalRegistry).values([
      {
        id: pair.rawRegistryId,
        datasetId,
        kind: "raw",
        physicalName: rawTable,
      },
      {
        id: pair.enrichmentRegistryId,
        datasetId,
        kind: "enrichment",
        physicalName: workTable,
      },
    ]);
    // One cell truly empty, one only spaces, one with a value to keep.
    await workPool.query(
      `UPDATE "${workTable}" w SET "${fieldKey}" =
         CASE r.f_1 WHEN 'spaces' THEN '   ' WHEN 'filled' THEN 'kept' END
         FROM "${rawTable}" r WHERE r.mario_id = w.mario_id`,
    );
  });

  afterAll(async () => {
    const manage = getManageDb();
    await deleteDatasetColumnMappings(datasetId);
    await dropStagingTables([workTable, rawTable]);
    await manage.delete(datasets).where(eq(datasets.id, datasetId));
    await manage
      .delete(tableFields)
      .where(eq(tableFields.catalogId, catalogId));
    await manage
      .delete(catalogTables)
      .where(eq(catalogTables.catalogId, catalogId));
    await manage.delete(fieldDefinitions).where(eq(fieldDefinitions.id, defId));
    await manage.delete(catalogs).where(eq(catalogs.id, catalogId));
    await manage.delete(users).where(eq(users.id, userId));
  });

  it("fills empty and blank-only cells and keeps filled ones", async () => {
    const result = await fill("f_1", "only_empty");

    expect(await cells()).toEqual({
      empty: "empty",
      spaces: "spaces",
      filled: "kept",
    });
    expect(result).toMatchObject({ written: 2, skipped: 1 });
  });

  it("overwrites every cell, a blank raw value clearing it", async () => {
    const result = await fill("f_2", "overwrite");

    expect(await cells()).toEqual({ empty: "x", spaces: null, filled: "z" });
    expect(result).toMatchObject({ written: 3, skipped: 0 });
  });

  it("records the fill as the mapping of each table it covers", async () => {
    await fill("f_2", "overwrite");

    const mappings = await listColumnMappings(datasetId);

    expect(mappings).toMatchObject([
      {
        catalogTableId: tableId,
        fieldKey,
        rawColumn: "f_2",
        writeMode: "overwrite",
      },
    ]);
  });

  it("leaves rows not yet assigned when the fill covers its tables only", async () => {
    await resetRows();

    const result = await fill("f_1", "only_empty", false);

    expect(await cells()).toEqual({ empty: null, spaces: null, filled: null });
    expect(result).toMatchObject({ written: 0, skipped: 3 });
  });

  it("gives a row that joins the table what the mapping records", async () => {
    await resetRows();
    await fill("f_1", "only_empty", false);
    const rowId = await assign("spaces");

    const changed = await applyColumnMappingsToRows({
      datasetId,
      rowIds: [rowId],
    });

    expect(await cells()).toEqual({
      empty: null,
      spaces: "spaces",
      filled: null,
    });
    expect(changed).toBe(1);
  });

  it("leaves a row that is still unassigned when asked to apply the mapping", async () => {
    await resetRows();
    await fill("f_1", "only_empty", false);
    const rowId = await assign("empty");
    await workPool.query(
      `UPDATE "${workTable}" SET target_table_id = NULL WHERE row_id = $1`,
      [rowId],
    );

    const changed = await applyColumnMappingsToRows({
      datasetId,
      rowIds: [rowId],
    });

    expect(changed).toBe(0);
    expect(await cells()).toEqual({ empty: null, spaces: null, filled: null });
  });
});
