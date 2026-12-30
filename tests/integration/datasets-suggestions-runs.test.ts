import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";

import { loadConfig, loadWorkDatabaseUrl } from "@/core/config";
import { getManageDb } from "@/core/db/manage";
import { getOrCreatePool } from "@/core/db/pool";
import {
  datasets,
  fieldDefinitions,
  catalogTables,
  catalogs,
  commits,
  physicalRegistry,
  fieldRules,
  runs,
  tableFields,
  tableRoutes,
  teamCatalogs,
  teamMemberPermissions,
  teamMembers,
  teams,
  users,
} from "@/core/db/schema/manage";
import { ConflictError, ForbiddenError } from "@/core/errors";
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
import { queryWorkReadOnly } from "@/core/physical/query";
import { ACCESS_COOKIE, issueAccessToken } from "@/core/security";
import { loadDatasetTrees } from "@/modules/datasets/public";
import {
  approveRows,
  duplicateRows,
  locateDatasetRow,
  patchCell,
  queryDatasetEnrichmentRows,
  queryDatasetRawRows,
  returnRows,
  reopenRows,
  sendRows,
  sendSelection,
  withdrawRows,
  setTargetTable,
  toggleSelectionRow,
} from "@/modules/datasets/service";
import { applyTargetChange } from "@/modules/datasets/service/assign-target";
import { deleteEmptyCatalog } from "@/modules/catalog/service";
import { createOrReuseRun } from "@/modules/runs/public";
import { loadStandardSnapshot } from "@/modules/standards/public";
import { runFill } from "@/modules/rules/service/runs/fill-run";
import { runTableRouting } from "@/modules/rules/service/runs/table-routes-run";
import { linkDefaultRequired } from "@/modules/rules/public";

const ALL_ROWS = 10_000;
const RAW_COLUMNS = ["f_1", "f_2"].map((name) => ({
  source_name: name,
  physical_name: name,
  pg_type: "text",
}));

function listWorkRows(workTable: string, fieldKeys: readonly string[]) {
  return listWorkRowsAfter({
    workTable,
    fieldKeys,
    afterRowId: null,
    limit: ALL_ROWS,
  });
}

async function listRawRows(rawTable: string, workTable: string) {
  const work = await listWorkRows(workTable, []);
  return listRawRowsByIds({
    rawTable,
    columns: RAW_COLUMNS,
    marioIds: work.map((row) => row.mario_id),
  });
}

async function* sourceRows(rows: string[][]): AsyncGenerator<string[]> {
  yield* await Promise.resolve(rows);
}

async function readCell(workTable: string, rowId: string, fieldKey: string) {
  const rows = await listWorkRows(workTable, [fieldKey]);
  const row = rows.find((each) => each.row_id === rowId);
  if (!row) throw new Error("expected the row");
  return { value: row.fields[fieldKey] ?? null, rowVersion: row.row_version };
}

/** The tables an import leaves behind: loaded raw rows, one work row each. */
async function importStagingPair(input: {
  datasetId: string;
  fieldKeys: string[];
  rows: string[][];
}) {
  const rawColumns = RAW_COLUMNS.map((column) => ({
    physicalName: column.physical_name,
    pgType: column.pg_type,
    nullable: true,
  }));
  const pair = await createRawAndEnrichmentTables({
    suffix: createSystemId("TBL").replaceAll("-", "").slice(-16),
    rawColumns,
    enrichmentColumns: input.fieldKeys.map((name) => ({
      physicalName: name,
      pgType: "text",
      nullable: true,
    })),
  });
  await loadRawRows({
    physicalName: pair.rawPhysicalName,
    sourceColumns: RAW_COLUMNS.map((column) => column.physical_name),
    columns: rawColumns,
    rows: sourceRows(input.rows),
  });
  await seedEnrichmentRows({
    rawPhysicalName: pair.rawPhysicalName,
    enrichmentPhysicalName: pair.enrichmentPhysicalName,
    refIdPrefix: input.datasetId,
  });
  return pair;
}

describe("datasets + suggestion runs + row ops", () => {
  const userId = createSystemId("USR");
  const catalogId = createSystemId("CAT");
  const tableA = createSystemId("CTB");
  const tableB = createSystemId("CTB");
  const fieldDefId = createSystemId("FLD");
  const fieldIdA = createSystemId("TFD");
  const fieldIdB = createSystemId("TFD");
  const textDefId = createSystemId("FLD");
  const textFieldA = createSystemId("TFD");
  const routeId = createSystemId("TRT");
  const colLinkId = createSystemId("FRL");
  const boolDefId = createSystemId("FLD");
  const boolFieldA = createSystemId("TFD");
  const valLinkId = createSystemId("FRL");
  const idKey = `id_${fieldDefId.slice(-8).toLowerCase()}`;
  const textKey = `txt_${textDefId.slice(-8).toLowerCase()}`;
  const boolKey = `flg_${boolDefId.slice(-8).toLowerCase()}`;
  let datasetId = "";
  let rawTable = "";
  let workTable = "";
  let authRequest: Request;
  let manage: ReturnType<typeof getManageDb>;
  let workPool: ReturnType<typeof getOrCreatePool>;

  beforeAll(async () => {
    manage = getManageDb();
    workPool = getOrCreatePool("workPool", loadWorkDatabaseUrl());

    await manage.insert(users).values({
      id: userId,
      email: `it-ds-${userId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT DS",
      isSuperAdmin: true,
    });
    await manage.insert(catalogs).values({
      id: catalogId,
      key: `it-ds-catalog-${catalogId}`,
      displayName: `it-ds-catalog-${catalogId}`,
      alias: `it-ds-catalog-${catalogId}`,
    });
    await manage.insert(catalogTables).values([
      {
        id: tableA,
        catalogId,
        key: "roads",
        displayName: "roads",
        alias: "roads",
      },
      {
        id: tableB,
        catalogId,
        key: "buildings",
        displayName: "buildings",
        alias: "buildings",
      },
    ]);
    await manage.insert(fieldDefinitions).values([
      {
        id: fieldDefId,
        key: idKey,
        labelHe: "מזהה",
        status: "approved",
        proposedBy: userId,
        isSystem: true,
        decidedBy: userId,
        decidedAt: new Date(),
      },
      {
        id: textDefId,
        key: textKey,
        labelHe: "טקסט",
        status: "approved",
        proposedBy: userId,
        isSystem: false,
        decidedBy: userId,
        decidedAt: new Date(),
      },
      {
        id: boolDefId,
        key: boolKey,
        labelHe: "דגל",
        status: "approved",
        proposedBy: userId,
        isSystem: false,
        decidedBy: userId,
        decidedAt: new Date(),
      },
    ]);

    await manage.insert(tableFields).values([
      {
        id: fieldIdA,
        catalogId,
        catalogTableId: tableA,
        fieldDefinitionId: fieldDefId,
        dataType: "guid",
        typeParams: {},
        physicalName: idKey,
        fillMode: "manual",
        isId: true,
        sortOrder: 0,
      },
      {
        id: textFieldA,
        catalogId,
        catalogTableId: tableA,
        fieldDefinitionId: textDefId,
        dataType: "text",
        typeParams: {},
        physicalName: textKey,
        fillMode: "manual",
        isId: false,
        sortOrder: 1,
      },
      {
        id: fieldIdB,
        catalogId,
        catalogTableId: tableB,
        fieldDefinitionId: fieldDefId,
        dataType: "guid",
        typeParams: {},
        physicalName: idKey,
        fillMode: "manual",
        isId: true,
        sortOrder: 0,
      },
      {
        id: boolFieldA,
        catalogId,
        catalogTableId: tableA,
        fieldDefinitionId: boolDefId,
        dataType: "bool",
        typeParams: {},
        physicalName: boolKey,
        fillMode: "manual",
        isId: false,
        sortOrder: 2,
      },
    ]);
    // Required, as every field the app adds to a table starts out.
    for (const tableFieldId of [fieldIdA, textFieldA, fieldIdB, boolFieldA]) {
      await linkDefaultRequired({ catalogId, tableFieldId });
    }

    await manage.insert(tableRoutes).values({
      id: routeId,
      catalogId,
      catalogTableId: tableA,
      conditions: [],
      rank: 0,
    });
    await manage.insert(fieldRules).values([
      {
        id: colLinkId,
        catalogId,
        tableFieldId: textFieldA,
        action: "fill",
        sourceKind: "raw_field",
        params: { column: "f_1" },
        writeMode: "overwrite",
        conditions: [],
        rank: 0,
      },
      {
        id: valLinkId,
        catalogId,
        tableFieldId: boolFieldA,
        action: "fill",
        sourceKind: "bool",
        params: { otherwise: "false" },
        writeMode: "overwrite",
        conditions: [{ on: "raw:f_1", op: "equals", value: "alpha", grp: 0 }],
        rank: 0,
      },
    ]);

    const { authJwtSecret } = loadConfig();
    const accessToken = await issueAccessToken(
      { sub: userId, tokenVersion: 0 },
      authJwtSecret,
    );
    authRequest = new Request("http://localhost/", {
      headers: { cookie: `${ACCESS_COOKIE}=${accessToken}` },
    });

    datasetId = createSystemId("DST");
    const fieldKeys = [idKey, textKey, boolKey];
    const pair = await importStagingPair({
      datasetId,
      fieldKeys,
      rows: [
        ["alpha", "x"],
        ["beta", "y"],
      ],
    });
    rawTable = pair.rawPhysicalName;
    workTable = pair.enrichmentPhysicalName;
    await manage.insert(datasets).values({
      id: datasetId,
      catalogId,
      name: `it-ds-${datasetId}`,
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
    await manage.delete(runs).where(eq(runs.datasetId, datasetId));
    await manage.delete(datasets).where(eq(datasets.id, datasetId));
    await manage.delete(fieldRules).where(eq(fieldRules.catalogId, catalogId));
    await manage
      .delete(tableRoutes)
      .where(eq(tableRoutes.catalogId, catalogId));
    await manage
      .delete(tableFields)
      .where(eq(tableFields.catalogId, catalogId));
    await manage
      .delete(catalogTables)
      .where(eq(catalogTables.catalogId, catalogId));
    await manage
      .delete(fieldDefinitions)
      .where(eq(fieldDefinitions.id, fieldDefId));
    await manage
      .delete(fieldDefinitions)
      .where(eq(fieldDefinitions.id, textDefId));
    await manage
      .delete(fieldDefinitions)
      .where(eq(fieldDefinitions.id, boolDefId));
    await manage.delete(catalogs).where(eq(catalogs.id, catalogId));
    await manage.delete(users).where(eq(users.id, userId));
    void workPool;
  });

  it("assigns one table, fills column, duplicates, and retargets copy", async () => {
    const tableResult = await runTableRouting({ datasetId });
    expect(tableResult.assigned).toBe(2);

    let rows = await listWorkRows(workTable, [idKey, textKey]);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.target_table_id === tableA)).toBe(true);
    expect(rows.every((r) => r.instance_no === 0)).toBe(true);
    expect(rows.every((r) => (r.fields[idKey] ?? "").length > 0)).toBe(true);

    const colResult = await runFill({ datasetId });
    expect(colResult.written).toBeGreaterThan(0);
    rows = await listWorkRows(workTable, [idKey, textKey]);
    expect(rows.some((r) => r.fields[textKey] === "alpha")).toBe(true);

    const first = rows[0];
    expect(first).toBeDefined();
    if (!first) throw new Error("expected first work row");
    // Exercise unique(mario_id, instance_no) directly on work PG.
    const insert = await workPool.query(
      `INSERT INTO "${workTable}" (mario_id, ref_id, target_table_id, instance_no, "${idKey}", "${textKey}")
       VALUES ($1, $2, $3, 1, gen_random_uuid()::text, $4)
       RETURNING row_id`,
      [first.mario_id, first.ref_id, tableB, first.fields[textKey]],
    );
    const copyId = insert.rows[0]?.row_id as string;
    expect(copyId).toBeTruthy();

    rows = await listWorkRows(workTable, [idKey, textKey]);
    expect(rows).toHaveLength(3);
    const copy = rows.find((r) => r.row_id === copyId);
    expect(copy).toBeDefined();
    if (!copy) throw new Error("expected duplicated work row");
    expect(copy.instance_no).toBe(1);
    expect(copy.target_table_id).toBe(tableB);
    expect(copy.mario_id).toBe(first.mario_id);

    await expect(
      workPool.query(
        `INSERT INTO "${workTable}" (mario_id, ref_id, instance_no) VALUES ($1, 'dup', 1)`,
        [first.mario_id],
      ),
    ).rejects.toThrow();
  });

  it("writes boolean fills with otherwise per §9.2", async () => {
    const valueResult = await runFill({ datasetId });
    expect(valueResult.written).toBeGreaterThan(0);

    const fieldKeys = [idKey, textKey, boolKey];
    const rawRows = await listRawRows(rawTable, workTable);
    const workRows = await listWorkRows(workTable, fieldKeys);
    const alphaRaw = rawRows.find((g) => g.fields.f_1 === "alpha");
    const betaRaw = rawRows.find((g) => g.fields.f_1 === "beta");
    expect(alphaRaw).toBeDefined();
    expect(betaRaw).toBeDefined();

    const alphaWrk = workRows.find(
      (r) =>
        r.mario_id === alphaRaw?.mario_id &&
        r.target_table_id === tableA &&
        r.instance_no === 0,
    );
    const betaWrk = workRows.find(
      (r) =>
        r.mario_id === betaRaw?.mario_id &&
        r.target_table_id === tableA &&
        r.instance_no === 0,
    );
    expect(alphaWrk?.fields[boolKey]).toBe("true");
    expect(betaWrk?.fields[boolKey]).toBe("false");
  });

  it("duplicateRows assigns next instance_no and new identity GUID", async () => {
    const fieldKeys = [idKey, textKey, boolKey];
    const rawRows = await listRawRows(rawTable, workTable);
    const betaRaw = rawRows.find((g) => g.fields.f_1 === "beta");
    expect(betaRaw).toBeDefined();
    if (!betaRaw) throw new Error("expected beta gen row");

    const beforeRows = await listWorkRows(workTable, fieldKeys);
    const source = beforeRows.find(
      (r) => r.mario_id === betaRaw.mario_id && r.instance_no === 0,
    );
    expect(source).toBeDefined();
    if (!source) throw new Error("expected beta work row");

    const maxBefore = Math.max(
      ...beforeRows
        .filter((r) => r.mario_id === source.mario_id)
        .map((r) => r.instance_no),
    );
    const identityBefore = source.fields[idKey];

    const dup = await duplicateRows({
      scope: { request: authRequest, datasetId },
      body: { row_ids: [source.row_id] },
    });
    expect(dup.created).toBe(1);

    const afterRows = await listWorkRows(workTable, fieldKeys);
    const copy = afterRows.find(
      (r) => r.mario_id === source.mario_id && r.instance_no === maxBefore + 1,
    );
    expect(copy).toBeDefined();
    if (!copy) throw new Error("expected duplicated row");
    expect(copy.target_table_id).toBe(source.target_table_id);
    expect(copy.fields[idKey]).toBeTruthy();
    expect(copy.fields[idKey]).not.toBe(identityBefore);
  });

  it("applyTargetChange retargets a copy and regenerates identity", async () => {
    const fieldKeys = [idKey, textKey, boolKey];
    const { trees, identityByTable, fieldMetas } = loadDatasetTrees(
      await loadStandardSnapshot(catalogId),
    );

    const rows = await listWorkRows(workTable, fieldKeys);
    const copy = rows.find(
      (r) => r.target_table_id === tableA && r.instance_no > 0,
    );
    expect(copy).toBeDefined();
    if (!copy) throw new Error("expected a duplicated copy on roads");

    const identityBefore = copy.fields[idKey];
    await applyTargetChange({
      workTable,
      row: copy,
      targetTableId: tableB,
      trees,
      identityByTable,
      fieldMetas,
      fieldKeys,
    });

    const after = (await listWorkRows(workTable, fieldKeys)).find(
      (r) => r.row_id === copy.row_id,
    );
    expect(after?.target_table_id).toBe(tableB);
    expect(after?.fields[idKey]).toBeTruthy();
    expect(after?.fields[idKey]).not.toBe(identityBefore);
    expect(after?.fields[textKey]).toBeNull();
    expect(after?.fields[boolKey]).toBeNull();
  });

  it("keeps entity_status in step with every write to a row", async () => {
    const fieldKeys = [idKey, textKey, boolKey];
    const statusOf = async (rowId: string) => {
      const result = await workPool.query(
        `SELECT entity_status FROM "${workTable}" WHERE row_id = $1`,
        [rowId],
      );
      return result.rows[0]?.entity_status as string;
    };
    const loadRow = async (rowId: string) => {
      const rows = await listWorkRows(workTable, fieldKeys);
      const row = rows.find((r) => r.row_id === rowId);
      if (!row) throw new Error("expected the work row");
      return row;
    };
    const setText = async (rowId: string, value: string) => {
      const row = await loadRow(rowId);
      return patchCell({
        scope: {
          request: new Request("http://localhost/", {
            headers: {
              cookie: authRequest.headers.get("cookie") ?? "",
              "if-match": `"${row.row_version}"`,
            },
          }),
          datasetId,
        },
        rowId,
        fieldKey: textKey,
        body: { value },
      });
    };

    const rows = await listWorkRows(workTable, fieldKeys);
    const source = rows.find(
      (r) => r.target_table_id === tableA && r.instance_no === 0,
    );
    if (!source) throw new Error("expected an assigned row");
    const rowId = source.row_id;
    // The column and value runs above filled every field.
    expect(await statusOf(rowId)).toBe("ready");

    const cleared = await setText(rowId, "");
    expect(await statusOf(rowId)).toBe("tagged");
    // Storing the status is not an edit: the client's version stays valid.
    expect((await loadRow(rowId)).row_version).toBe(cleared.row_version);
    await setText(rowId, "again");
    expect(await statusOf(rowId)).toBe("ready");

    const scope = { request: authRequest, datasetId };
    const before = new Set(rows.map((r) => r.row_id));
    await duplicateRows({ scope, body: { row_ids: [rowId] } });
    const copy = (await listWorkRows(workTable, fieldKeys)).find(
      (r) => !before.has(r.row_id),
    );
    if (!copy) throw new Error("expected a copy");
    expect(await statusOf(copy.row_id)).toBe("ready");

    await setTargetTable(scope, {
      row_ids: [copy.row_id],
      target_table_id: null,
    });
    expect(await statusOf(copy.row_id)).toBe("untagged");
  });

  it("sends ready rows only, and lets only a team lead approve them", async () => {
    const teamId = createSystemId("TEM");
    const members = {
      editor: {
        id: createSystemId("USR"),
        actions: ["view_datasets", "update_table"],
      },
      lead: { id: createSystemId("USR"), actions: ["publish"] },
    };
    await manage.insert(teams).values({ id: teamId, name: teamId });
    await manage.insert(teamCatalogs).values({ teamId, catalogId });
    const requestAs = async (member: { id: string; actions: string[] }) => {
      await manage.insert(users).values({
        id: member.id,
        email: `${member.id.toLowerCase()}@example.com`,
        passwordHash: "x",
        displayName: member.id,
      });
      await manage.insert(teamMembers).values({ teamId, userId: member.id });
      await manage.insert(teamMemberPermissions).values(
        member.actions.map((action) => ({
          teamId,
          userId: member.id,
          action,
        })),
      );
      const token = await issueAccessToken(
        { sub: member.id, tokenVersion: 0 },
        loadConfig().authJwtSecret,
      );
      return new Request("http://localhost/", {
        headers: { cookie: `${ACCESS_COOKIE}=${token}` },
      });
    };
    const editor = await requestAs(members.editor);
    const lead = await requestAs(members.lead);

    try {
      const stored = async () => {
        const result = await workPool.query(
          `SELECT row_id, entity_status, sent_by, approved_by, target_table_id FROM "${workTable}"`,
        );
        return new Map(result.rows.map((row) => [row.row_id as string, row]));
      };
      const rows = await stored();
      const idsOf = (status: string, tableId?: string) =>
        [...rows].flatMap(([id, row]) =>
          row.entity_status === status &&
          (tableId === undefined || row.target_table_id === tableId)
            ? [id]
            : [],
        );
      // A row of the table that has the text field the test edits below.
      const [readyId] = idsOf("ready", tableA);
      const [untaggedId] = idsOf("untagged");
      if (!readyId || !untaggedId) throw new Error("expected both statuses");
      for (const rowId of [readyId, untaggedId]) {
        await toggleSelectionRow(editor, datasetId, {
          op: "add",
          row_id: rowId,
        });
      }

      await expect(
        sendSelection(lead, datasetId, { expected_selected: 1 }),
      ).rejects.toThrow(ForbiddenError);
      await expect(
        sendSelection(editor, datasetId, { expected_selected: 1 }),
      ).rejects.toThrow(ConflictError);
      expect(
        await sendSelection(editor, datasetId, { expected_selected: 2 }),
      ).toEqual({ changed: 1, skipped: 1 });
      expect((await stored()).get(readyId)).toMatchObject({
        entity_status: "sent",
        sent_by: members.editor.id,
      });
      expect((await stored()).get(untaggedId)?.entity_status).toBe("untagged");

      // A sent row is locked: it is skipped, and keeps its status.
      expect(
        await setTargetTable(
          { request: editor, datasetId },
          { row_ids: [readyId], target_table_id: null },
        ),
      ).toEqual({ changed: 0, skipped: 1 });
      await runFill({ datasetId });
      expect((await stored()).get(readyId)?.entity_status).toBe("sent");

      const body = { row_ids: [readyId, untaggedId] };
      const returnBody = { ...body, note: "fix the name" };
      await expect(
        returnRows({ request: editor, datasetId }, returnBody),
      ).rejects.toThrow(ForbiddenError);
      expect(
        await returnRows({ request: lead, datasetId }, returnBody),
      ).toEqual({ changed: 1, skipped: 1 });
      expect((await stored()).get(readyId)).toMatchObject({
        entity_status: "returned",
        sent_by: null,
      });
      // Returned rows can be sent again.
      expect(
        await sendSelection(editor, datasetId, { expected_selected: 2 }),
      ).toEqual({ changed: 1, skipped: 1 });

      await expect(
        approveRows(
          { request: editor, datasetId, idempotencyKey: "it-approve-0" },
          body,
        ),
      ).rejects.toThrow(ForbiddenError);
      const first = {
        request: lead,
        datasetId,
        idempotencyKey: "it-approve-1",
      };
      const approval = await approveRows(first, body);
      expect(approval).toEqual({
        changed: 1,
        skipped: 1,
        details: { incomplete: 0 },
        commit_id: expect.stringMatching(/^CMT-/),
      });
      // The same request again is answered the same, and approves nothing.
      expect(await approveRows(first, body)).toEqual(approval);
      expect((await stored()).get(readyId)).toMatchObject({
        entity_status: "approved",
        approved_by: members.lead.id,
      });

      // Who may edit follows the stage: nobody once approved, the team lead
      // once sent, the editor again after taking the row back.
      const only = { row_ids: [readyId] };
      const { value: originalValue } = await readCell(
        workTable,
        readyId,
        textKey,
      );
      const edit = async (member: Request, value: string | null) => {
        const { rowVersion } = await readCell(workTable, readyId, textKey);
        const headers = new Headers(member.headers);
        headers.set("if-match", `"${rowVersion}"`);
        return patchCell({
          scope: { request: new Request(member.url, { headers }), datasetId },
          rowId: readyId,
          fieldKey: textKey,
          body: { value },
        });
      };
      await expect(edit(editor, "x")).rejects.toThrow(ConflictError);
      await expect(edit(lead, "x")).rejects.toThrow(ConflictError);
      await expect(
        reopenRows({ request: editor, datasetId }, only),
      ).rejects.toThrow(ForbiddenError);
      expect(await reopenRows({ request: lead, datasetId }, only)).toEqual({
        changed: 1,
        skipped: 0,
      });
      expect((await stored()).get(readyId)).toMatchObject({
        entity_status: "sent",
        approved_by: null,
      });

      await expect(edit(editor, "x")).rejects.toThrow(ConflictError);
      await edit(lead, null);
      expect((await stored()).get(readyId)?.entity_status).toBe("sent");
      expect(
        await approveRows(
          { request: lead, datasetId, idempotencyKey: "it-approve-2" },
          only,
        ),
      ).toEqual({
        changed: 0,
        skipped: 1,
        details: { incomplete: 1 },
      });

      expect(await withdrawRows({ request: editor, datasetId }, only)).toEqual({
        changed: 1,
        skipped: 0,
      });
      expect((await stored()).get(readyId)?.entity_status).toBe("tagged");
      expect(
        (await sendRows({ request: editor, datasetId }, only)).changed,
      ).toBe(0);
      await expect(edit(lead, "x")).rejects.toThrow(ForbiddenError);
      await edit(editor, originalValue);
      expect(
        (await sendRows({ request: editor, datasetId }, only)).changed,
      ).toBe(1);
    } finally {
      await manage.delete(teams).where(eq(teams.id, teamId));
      await manage.delete(commits).where(eq(commits.datasetId, datasetId));
      for (const { id } of Object.values(members)) {
        await manage.delete(runs).where(eq(runs.createdBy, id));
        await manage.delete(users).where(eq(users.id, id));
      }
      // The tests below read the rows as they were.
      await workPool.query(
        `UPDATE "${workTable}" SET sent_by = NULL, sent_at = NULL, approved_by = NULL, approved_at = NULL, commit_id = NULL, entity_status = 'ready' WHERE sent_at IS NOT NULL`,
      );
    }
  });

  const runInput = (operation: "value_suggestion" | "column_suggestion") => ({
    userId,
    operationType: operation,
    datasetId,
    idempotencyKey: `it-ds-${operation}-${datasetId.toLowerCase()}`,
    requestBody: { probe: true },
  });

  const waitForStatus = (runId: string, status: string) =>
    vi.waitFor(async () => {
      const [row] = await manage.select().from(runs).where(eq(runs.id, runId));
      expect(row?.status).toBe(status);
    });

  it("createOrReuseRun reuses a run for the same idempotency key", async () => {
    const base = {
      ...runInput("value_suggestion"),
      execute: () => Promise.resolve({ probe: "ok" }),
    };
    const first = await createOrReuseRun(base);
    await waitForStatus(first.dto.id, "completed");
    const second = await createOrReuseRun(base);
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.dto.id).toBe(first.dto.id);
    expect(second.dto.result).toEqual({ probe: "ok" });

    await expect(
      createOrReuseRun({ ...base, operationType: "column_suggestion" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("cancels at a checkpoint and blocks a second active run", async () => {
    const gate = Promise.withResolvers<undefined>();
    const first = await createOrReuseRun({
      ...runInput("value_suggestion"),
      idempotencyKey: `it-ds-cancel-${datasetId.toLowerCase()}`,
      execute: async ({ checkpoint }) => {
        await gate.promise;
        await checkpoint(50);
        return {};
      },
    });
    await waitForStatus(first.dto.id, "running");

    await expect(
      createOrReuseRun({
        ...runInput("column_suggestion"),
        idempotencyKey: `it-ds-second-${datasetId.toLowerCase()}`,
        execute: () => Promise.resolve({}),
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    await manage
      .update(runs)
      .set({ cancelRequested: true })
      .where(eq(runs.id, first.dto.id));
    gate.resolve(undefined);
    await waitForStatus(first.dto.id, "cancelled");
  });

  it("settles an idempotently reused run as failed when it went stale", async () => {
    const base = {
      ...runInput("column_suggestion"),
      // Never settles: models a run whose process died mid-flight.
      execute: () => new Promise<Record<string, unknown>>(() => undefined),
    };
    const first = await createOrReuseRun(base);
    await waitForStatus(first.dto.id, "running");
    await manage
      .update(runs)
      .set({ updatedAt: new Date(Date.now() - 60 * 60 * 1000) })
      .where(eq(runs.id, first.dto.id));

    const reused = await createOrReuseRun(base);

    expect(reused.created).toBe(false);
    expect(reused.dto.id).toBe(first.dto.id);
    expect(reused.dto.status).toBe("failed");
    expect(reused.dto.error_message).toContain("interrupted");
  });

  it("refuses to hard-delete a catalog that still has datasets", async () => {
    await expect(
      deleteEmptyCatalog(authRequest, catalogId),
    ).rejects.toBeInstanceOf(ConflictError);

    const [still] = await manage
      .select()
      .from(catalogs)
      .where(eq(catalogs.id, catalogId));
    expect(still?.id).toBe(catalogId);
  });

  it("rejects writes through the read-only work query and keeps the rows", async () => {
    const before = await workPool.query(
      `SELECT count(*)::int AS n FROM "${workTable}"`,
    );

    await expect(
      queryWorkReadOnly(sql.raw(`DELETE FROM "${workTable}"`)),
    ).rejects.toThrow();

    const after = await workPool.query(
      `SELECT count(*)::int AS n FROM "${workTable}"`,
    );
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  /** More rows than one suggestion batch holds. */
  const BULK_ROWS = 1_100;

  const rowsByRawValue = async (value: string) => {
    const work = await listWorkRows(workTable, [idKey, textKey, boolKey]);
    const gen = await listRawRows(rawTable, workTable);
    const ids = new Set(
      gen.filter((g) => g.fields.f_1 === value).map((g) => g.mario_id),
    );
    return work.filter((row) => ids.has(row.mario_id));
  };

  it("runs a suggestion over more rows than one batch", async () => {
    await workPool.query(
      `WITH inserted AS (
         INSERT INTO "${rawTable}" (mario_row_no, f_1, f_2)
         SELECT n, 'bulk', 'z' FROM generate_series(1000, ${999 + BULK_ROWS}) AS n
         RETURNING mario_id, mario_row_no
       )
       INSERT INTO "${workTable}" (mario_id, ref_id)
       SELECT mario_id, 'it-' || mario_row_no FROM inserted`,
    );

    await runFill({ datasetId });

    const bulk = await rowsByRawValue("bulk");
    expect(bulk).toHaveLength(BULK_ROWS);
    expect(bulk.every((row) => row.fields[textKey] === "bulk")).toBe(true);
  });

  it("leaves a row alone when it changed since it was read", async () => {
    const [row] = await rowsByRawValue("bulk");
    if (!row) throw new Error("expected a bulk row");

    const applied = await updateWorkRows({
      workTable,
      updates: [
        {
          rowId: row.row_id,
          patch: { [textKey]: "stale" },
          expectedRowVersion: row.row_version - 1,
        },
      ],
    });

    expect(applied.size).toBe(0);
    const after = (await rowsByRawValue("bulk")).find(
      (r) => r.row_id === row.row_id,
    );
    expect(after?.fields[textKey]).toBe("bulk");
    expect(after?.row_version).toBe(row.row_version);
  });

  it("re-runs suggestions only on the rows whose target table changed", async () => {
    const [changed, untouched] = await rowsByRawValue("bulk");
    if (!changed || !untouched) throw new Error("expected two bulk rows");

    const result = await setTargetTable(
      { request: authRequest, datasetId },
      { row_ids: [changed.row_id], target_table_id: tableA },
    );

    expect(result).toEqual({ changed: 1, skipped: 0 });
    const after = await rowsByRawValue("bulk");
    const retargeted = after.find((r) => r.row_id === changed.row_id);
    expect(retargeted?.fields[boolKey]).toBe("false");
    expect(after.find((r) => r.row_id === untouched.row_id)?.row_version).toBe(
      untouched.row_version,
    );
  });

  it("gives concurrent duplicates of one row distinct instance numbers", async () => {
    const source = (await rowsByRawValue("bulk")).at(-1);
    if (!source) throw new Error("expected a bulk row");
    const duplicate = () =>
      duplicateRows({
        scope: { request: authRequest, datasetId },
        body: { row_ids: [source.row_id] },
      });

    const results = await Promise.all([duplicate(), duplicate(), duplicate()]);

    expect(results.map((r) => r.created)).toEqual([1, 1, 1]);
    const instances = (await rowsByRawValue("bulk"))
      .filter((r) => r.mario_id === source.mario_id)
      .map((r) => r.instance_no)
      .sort((a, b) => a - b);
    expect(instances).toEqual([0, 1, 2, 3]);
  });

  it("adds one line end point per raw row, even within one request", async () => {
    // A bulk row no earlier test duplicated.
    const source = (await rowsByRawValue("bulk"))[2];
    if (!source) throw new Error("expected a bulk row");
    const scope = { request: authRequest, datasetId };
    await updateWorkRows({
      workTable,
      updates: [
        { rowId: source.row_id, patch: { [textKey]: "LINESTRING(0 0, 1 2)" } },
      ],
    });
    await duplicateRows({ scope, body: { row_ids: [source.row_id] } });
    const lines = (await rowsByRawValue("bulk")).filter(
      (r) => r.mario_id === source.mario_id,
    );

    const result = await duplicateRows({
      scope,
      body: { row_ids: lines.map((r) => r.row_id) },
      lineEnd: {
        row_ids: lines.map((r) => r.row_id),
        wkt_field_key: textKey,
      },
    });

    expect(result.created).toBe(1);
    expect(result.details).toEqual({ not_line: 0, already_exists: 1 });
  });

  const viewRequest = (body: unknown) =>
    new Request(authRequest.url, {
      method: "POST",
      headers: authRequest.headers,
      body: JSON.stringify(body),
    });

  it("shows each copy as its own row, aligned in both grids", async () => {
    const source = (await rowsByRawValue("bulk"))[5];
    if (!source) throw new Error("expected a bulk row");
    await duplicateRows({
      scope: { request: authRequest, datasetId },
      body: { row_ids: [source.row_id] },
    });
    const query = {
      start_row: 0,
      end_row: 10,
      filter_model: {
        mario_id: {
          filterType: "text" as const,
          type: "equals" as const,
          filter: source.mario_id,
        },
      },
      include_total: true,
    };
    const request = viewRequest(query);
    const work = await queryDatasetEnrichmentRows(request, datasetId, query);
    const raw = await queryDatasetRawRows(request, datasetId, query);

    expect(work.last_row).toBe(2);
    expect(work.rows.map((row) => row.instance_no)).toEqual([0, 1]);
    expect(raw.rows.map((row) => row.row_id)).toEqual(
      work.rows.map((row) => row.row_id),
    );

    const [first, copy] = work.rows;
    if (!first || !copy) throw new Error("expected two rows");
    const afterFirst = await queryDatasetEnrichmentRows(request, datasetId, {
      ...query,
      start_row: 1,
      after: first.mario_cursor,
    });
    expect(afterFirst.rows.map((row) => row.row_id)).toEqual([copy.row_id]);

    await toggleSelectionRow(request, datasetId, {
      op: "add",
      row_id: copy.row_id,
    });
    const selected = await queryDatasetEnrichmentRows(
      request,
      datasetId,
      query,
    );
    expect(selected.rows.map((row) => row.mario_selected)).toEqual([
      false,
      true,
    ]);

    const location = await locateDatasetRow(request, datasetId, {
      mario_id: source.mario_id,
      filter_model: {},
      page_size: 100,
    });
    expect(location.row_id).toBe(first.row_id);
    expect(location.row_index).not.toBeNull();
  });
});
