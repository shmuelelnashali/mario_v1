import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

import { loadWorkDatabaseUrl } from "@/core/config";
import { getManageDb } from "@/core/db/manage";
import { getOrCreatePool } from "@/core/db/pool";
import {
  catalogTables,
  catalogs,
  datasets,
  fieldDefinitions,
  fieldRules,
  physicalRegistry,
  rules,
  tableFieldNodes,
  tableFieldValues,
  tableFields,
  tableRoutes,
  users,
} from "@/core/db/schema/manage";
import { createSystemId } from "@/core/ids";
import {
  createRawAndEnrichmentTables,
  dropStagingTables,
  listRawRowsByIds,
  listWorkRowsAfter,
  loadRawRows,
  seedEnrichmentRows,
  updateWorkRows,
} from "@/core/physical";
import * as rulesRepository from "@/modules/rules/repository";
import { runFill } from "@/modules/rules/service/runs/fill-run";
import { runTableRouting } from "@/modules/rules/service/runs/table-routes-run";

const RAW_COLUMNS = ["f_1", "f_2"].map((name) => ({
  source_name: name,
  physical_name: name,
  pg_type: "text",
}));

async function* sourceRows(rows: string[][]): AsyncGenerator<string[]> {
  yield* await Promise.resolve(rows);
}

/** Table routing and fills on a Dataset: ranks, library rules, allowed values and the hierarchy. */
describe("rules runs on a Dataset", () => {
  const suffix = createSystemId("IT")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const userId = createSystemId("USR");
  const catalogId = createSystemId("CAT");
  const tableA = createSystemId("CTB");
  const tableB = createSystemId("CTB");
  const defs = {
    id: createSystemId("FLD"),
    name: createSystemId("FLD"),
    district: createSystemId("FLD"),
    city: createSystemId("FLD"),
  };
  const defIds = Object.values(defs);
  const key = (name: string) => `${name}_${suffix.slice(-8)}`;
  const idKey = key("id");
  const nameKey = key("name");
  const districtKey = key("district");
  const cityKey = key("city");
  const fields = {
    idA: createSystemId("TFD"),
    idB: createSystemId("TFD"),
    name: createSystemId("TFD"),
    district: createSystemId("TFD"),
    city: createSystemId("TFD"),
  };
  const upperRuleId = createSystemId("RUL");
  const linkIds = {
    upper: createSystemId("FRL"),
    fallback: createSystemId("FRL"),
    inactive: createSystemId("FRL"),
    district: createSystemId("FRL"),
    city: createSystemId("FRL"),
  };
  const fieldKeys = [idKey, nameKey, districtKey, cityKey];
  const datasetId = createSystemId("DST");
  let manage: ReturnType<typeof getManageDb>;
  let workPool: ReturnType<typeof getOrCreatePool>;
  let rawTable = "";
  let workTable = "";

  async function snapshotRows() {
    const work = await listWorkRowsAfter({
      workTable,
      fieldKeys,
      afterRowId: null,
      limit: 1000,
    });
    const raw = await listRawRowsByIds({
      rawTable,
      columns: RAW_COLUMNS,
      marioIds: work.map((row) => row.mario_id),
    });
    const rawById = new Map(raw.map((row) => [row.mario_id, row]));
    return new Map(
      work.map((row) => {
        const source = rawById.get(row.mario_id)?.fields;
        return [`${source?.f_1 ?? ""}|${source?.f_2 ?? ""}`, row] as const;
      }),
    );
  }

  beforeAll(async () => {
    manage = getManageDb();
    workPool = getOrCreatePool("workPool", loadWorkDatabaseUrl());
    await manage.insert(users).values({
      id: userId,
      email: `it-rules-runs-${suffix}@example.com`,
      passwordHash: "x",
      displayName: "IT Rules Runs",
      isSuperAdmin: true,
    });
    await manage.insert(catalogs).values({
      id: catalogId,
      key: `it-rr-${suffix}`,
      displayName: "rr",
      alias: "rr",
    });
    await manage.insert(catalogTables).values([
      { id: tableA, catalogId, key: "roads", displayName: "r", alias: "r" },
      { id: tableB, catalogId, key: "buildings", displayName: "b", alias: "b" },
    ]);
    await manage.insert(fieldDefinitions).values(
      Object.entries(defs).map(([label, id]) => ({
        id,
        key: `${label}_${suffix}`.slice(0, 40),
        labelHe: label,
        status: "approved",
        isSystem: label === "id",
        proposedBy: userId,
        decidedBy: userId,
        decidedAt: new Date(),
      })),
    );
    const base = { catalogId, typeParams: {}, dataType: "text" };
    await manage.insert(tableFields).values([
      {
        ...base,
        id: fields.idA,
        catalogTableId: tableA,
        fieldDefinitionId: defs.id,
        dataType: "guid",
        physicalName: idKey,
        isId: true,
      },
      {
        ...base,
        id: fields.idB,
        catalogTableId: tableB,
        fieldDefinitionId: defs.id,
        dataType: "guid",
        physicalName: idKey,
        isId: true,
      },
      {
        ...base,
        id: fields.name,
        catalogTableId: tableA,
        fieldDefinitionId: defs.name,
        physicalName: nameKey,
        sortOrder: 1,
      },
      {
        ...base,
        id: fields.district,
        catalogTableId: tableA,
        fieldDefinitionId: defs.district,
        physicalName: districtKey,
        fillMode: "options",
        sortOrder: 2,
      },
      {
        ...base,
        id: fields.city,
        catalogTableId: tableA,
        fieldDefinitionId: defs.city,
        physicalName: cityKey,
        fillMode: "options",
        parentFieldId: fields.district,
        depth: 1,
        parentDepth: 0,
        sortOrder: 3,
      },
    ]);

    // district: north, south. city: haifa under north, eilat under south.
    const value = (id: string, fieldId: string, code: string) => ({
      id,
      tableFieldId: fieldId,
      code,
      labelHe: code,
    });
    const v = {
      north: createSystemId("TFV"),
      south: createSystemId("TFV"),
      haifa: createSystemId("TFV"),
      eilat: createSystemId("TFV"),
    };
    await manage
      .insert(tableFieldValues)
      .values([
        value(v.north, fields.district, "north"),
        value(v.south, fields.district, "south"),
        value(v.haifa, fields.city, "haifa"),
        value(v.eilat, fields.city, "eilat"),
      ]);
    const n = {
      north: createSystemId("TFN"),
      south: createSystemId("TFN"),
      haifa: createSystemId("TFN"),
      eilat: createSystemId("TFN"),
    };
    await manage.insert(tableFieldNodes).values([
      { id: n.north, tableFieldId: fields.district, valueId: v.north },
      { id: n.south, tableFieldId: fields.district, valueId: v.south },
      {
        id: n.haifa,
        tableFieldId: fields.city,
        valueId: v.haifa,
        parentFieldId: fields.district,
        parentNodeId: n.north,
      },
      {
        id: n.eilat,
        tableFieldId: fields.city,
        valueId: v.eilat,
        parentFieldId: fields.district,
        parentNodeId: n.south,
      },
    ]);

    await manage.insert(rules).values({
      id: upperRuleId,
      name: `it-upper-${suffix}`,
      action: "fill",
      type: "transform",
      transformKey: "to_upper",
      applicableTypes: ["text"],
    });
    const fill = (
      id: string,
      tableFieldId: string,
      overrides: Record<string, unknown>,
    ) => ({
      id,
      catalogId,
      tableFieldId,
      action: "fill",
      writeMode: "only_empty",
      conditions: [],
      rank: 0,
      ...overrides,
    });
    await manage.insert(fieldRules).values([
      fill(linkIds.upper, fields.name, {
        sourceKind: "rule",
        ruleId: upperRuleId,
        params: { source_field: "raw:f_2" },
        rank: 0,
      }),
      fill(linkIds.fallback, fields.name, {
        sourceKind: "fixed",
        params: { value: "fallback" },
        rank: 1,
      }),
      fill(linkIds.inactive, fields.name, {
        sourceKind: "fixed",
        params: { value: "inactive" },
        rank: 0,
        isActive: false,
      }),
      fill(linkIds.district, fields.district, {
        sourceKind: "raw_field",
        params: { column: "f_1" },
        rank: 0,
      }),
      fill(linkIds.city, fields.city, {
        sourceKind: "raw_field",
        params: { column: "f_2" },
        rank: 1,
      }),
    ]);
    await manage.insert(tableRoutes).values([
      {
        id: createSystemId("TRT"),
        catalogId,
        catalogTableId: tableB,
        conditions: [],
        rank: 0,
        isActive: false,
      },
      {
        id: createSystemId("TRT"),
        catalogId,
        catalogTableId: tableB,
        conditions: [{ on: "raw:f_1", op: "equals", value: "bld", grp: 0 }],
        rank: 1,
      },
      {
        id: createSystemId("TRT"),
        catalogId,
        catalogTableId: tableA,
        conditions: [],
        rank: 2,
      },
    ]);

    const rawColumns = RAW_COLUMNS.map((column) => ({
      physicalName: column.physical_name,
      pgType: column.pg_type,
      nullable: true,
    }));
    const pair = await createRawAndEnrichmentTables({
      suffix: createSystemId("TBL").replaceAll("-", "").slice(-16),
      rawColumns,
      enrichmentColumns: fieldKeys.map((name) => ({
        physicalName: name,
        pgType: "text",
        nullable: true,
      })),
    });
    await loadRawRows({
      physicalName: pair.rawPhysicalName,
      sourceColumns: RAW_COLUMNS.map((column) => column.physical_name),
      columns: rawColumns,
      rows: sourceRows([
        ["north", "haifa"],
        ["north", "eilat"],
        ["", "eilat"],
        ["mars", "haifa"],
        ["bld", "x"],
        ["north", ""],
      ]),
    });
    await seedEnrichmentRows({
      rawPhysicalName: pair.rawPhysicalName,
      enrichmentPhysicalName: pair.enrichmentPhysicalName,
      refIdPrefix: datasetId,
    });
    rawTable = pair.rawPhysicalName;
    workTable = pair.enrichmentPhysicalName;
    await manage.insert(datasets).values({
      id: datasetId,
      catalogId,
      name: `it-rr-${datasetId}`,
      rawColumns: RAW_COLUMNS,
      workColumns: fieldKeys.map((name) => ({ name })),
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
  });

  afterAll(async () => {
    await dropStagingTables([workTable, rawTable]);
    for (const table of [
      "standard_allowed_nodes",
      "standard_allowed_paths",
      "standard_field_types",
      "standard_lookup_loads",
    ]) {
      await workPool.query(`DELETE FROM ${table} WHERE catalog_id = $1`, [
        catalogId,
      ]);
    }
    await manage.delete(datasets).where(eq(datasets.id, datasetId));
    await manage.delete(fieldRules).where(eq(fieldRules.catalogId, catalogId));
    await manage
      .delete(tableRoutes)
      .where(eq(tableRoutes.catalogId, catalogId));
    await manage.delete(rules).where(eq(rules.id, upperRuleId));
    const fieldIds = Object.values(fields);
    await manage
      .delete(tableFieldNodes)
      .where(inArray(tableFieldNodes.tableFieldId, fieldIds));
    await manage
      .delete(tableFieldValues)
      .where(inArray(tableFieldValues.tableFieldId, fieldIds));
    await manage
      .delete(tableFields)
      .where(eq(tableFields.catalogId, catalogId));
    await manage
      .delete(catalogTables)
      .where(eq(catalogTables.catalogId, catalogId));
    await manage.delete(catalogs).where(eq(catalogs.id, catalogId));
    await manage
      .delete(fieldDefinitions)
      .where(inArray(fieldDefinitions.id, defIds));
    await manage.delete(users).where(eq(users.id, userId));
  });

  it("routes by rank: skips inactive routes and falls back to the catch-all", async () => {
    const result = await runTableRouting({ datasetId });
    expect(result).toMatchObject({ assigned: 6, kind: "table_assignment" });
    const rows = await snapshotRows();
    expect(rows.get("bld|x")?.target_table_id).toBe(tableB);
    for (const [raw, row] of rows) {
      if (raw !== "bld|x") expect(row.target_table_id).toBe(tableA);
    }
  });

  it("fills with a library transform, then the next fill when the first has no value", async () => {
    const rows = await snapshotRows();
    expect(rows.get("north|haifa")?.fields[nameKey]).toBe("HAIFA");
    expect(rows.get("north|")?.fields[nameKey]).toBe("fallback");
    // Another table's rows get nothing from fields they do not have.
    expect(rows.get("bld|x")?.fields[nameKey]).toBeNull();
  });

  it("writes only allowed values, filling a missing parent from the child", async () => {
    const rows = await snapshotRows();
    expect(rows.get("north|haifa")?.fields).toMatchObject({
      [districtKey]: "north",
      [cityKey]: "haifa",
    });
    // eilat is not a city of north: skipped, with a note on the row.
    const mismatch = rows.get("north|eilat");
    expect(mismatch?.fields[districtKey]).toBe("north");
    expect(mismatch?.fields[cityKey]).toBeNull();
    expect(mismatch?.row_notes).toMatchObject({
      [`fill_skipped:${cityKey}`]: "value_not_allowed",
    });
    // No district in the file: the city's only parent is filled in.
    expect(rows.get("|eilat")?.fields).toMatchObject({
      [districtKey]: "south",
      [cityKey]: "eilat",
    });
    // "mars" is no district; haifa then brings its own.
    const unknown = rows.get("mars|haifa");
    expect(unknown?.row_notes).toMatchObject({
      [`fill_skipped:${districtKey}`]: "value_not_allowed",
    });
    expect(unknown?.fields).toMatchObject({
      [districtKey]: "north",
      [cityKey]: "haifa",
    });
  });

  it("keeps a value that was edited by hand under only_empty", async () => {
    const row = (await snapshotRows()).get("north|haifa");
    if (!row) throw new Error("expected the haifa row");
    await updateWorkRows({
      workTable,
      updates: [{ rowId: row.row_id, patch: { [nameKey]: "manual" } }],
    });
    await runFill({ datasetId });
    expect((await snapshotRows()).get("north|haifa")?.fields[nameKey]).toBe(
      "manual",
    );
  });

  it("limits a run to the chosen library rules or field rules", async () => {
    const row = (await snapshotRows()).get("north|haifa");
    if (!row) throw new Error("expected the haifa row");
    await updateWorkRows({
      workTable,
      updates: [{ rowId: row.row_id, patch: { [nameKey]: null } }],
    });

    await runFill({ datasetId, ruleIds: [linkIds.fallback] });
    expect((await snapshotRows()).get("north|haifa")?.fields[nameKey]).toBe(
      "fallback",
    );

    await updateWorkRows({
      workTable,
      updates: [{ rowId: row.row_id, patch: { [nameKey]: null } }],
    });
    await runFill({ datasetId, ruleIds: [upperRuleId] });
    expect((await snapshotRows()).get("north|haifa")?.fields[nameKey]).toBe(
      "HAIFA",
    );
  });

  it("leaves a field mapped by hand to the mapping, assigned or not yet", async () => {
    const rows = await snapshotRows();
    const assigned = rows.get("north|haifa");
    const unassigned = rows.get("north|");
    if (!assigned || !unassigned) throw new Error("expected both rows");
    await updateWorkRows({
      workTable,
      updates: [assigned, unassigned].map((row) => ({
        rowId: row.row_id,
        patch: { [nameKey]: null },
      })),
    });
    await workPool.query(
      `UPDATE ${workTable} SET target_table_id = NULL WHERE row_id = $1`,
      [unassigned.row_id],
    );
    // The user mapped "name" by hand for table A only.
    await rulesRepository.upsertColumnMappings({
      datasetId,
      catalogTableIds: [tableA],
      fieldKey: nameKey,
      rawColumn: "f_1",
      writeMode: "overwrite",
    });

    await runFill({ datasetId });
    let after = await snapshotRows();
    expect(after.get("north|haifa")?.fields[nameKey]).toBeNull();
    expect(after.get("north|")?.fields[nameKey]).toBeNull();

    // Without the mapping the suggestion fills them again.
    await rulesRepository.deleteDatasetColumnMappings(datasetId);
    await runFill({ datasetId });
    after = await snapshotRows();
    expect(after.get("north|haifa")?.fields[nameKey]).toBe("HAIFA");
    expect(after.get("north|")?.fields[nameKey]).toBe("fallback");
  });

  it("clears the skipped-value note once the value is written", async () => {
    const before = (await snapshotRows()).get("north|eilat");
    if (!before) throw new Error("expected the mismatch row");
    expect(before.row_notes).toHaveProperty(`fill_skipped:${cityKey}`);
    // The district is set by hand to one that accepts the city.
    await updateWorkRows({
      workTable,
      updates: [{ rowId: before.row_id, patch: { [districtKey]: "south" } }],
    });
    await runFill({ datasetId });
    const after = (await snapshotRows()).get("north|eilat");
    expect(after?.fields[cityKey]).toBe("eilat");
    expect(after?.fields[districtKey]).toBe("south");
    expect(after?.row_notes).not.toHaveProperty(`fill_skipped:${cityKey}`);
  });
});
