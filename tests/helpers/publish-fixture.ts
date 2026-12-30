import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";

import { loadConfig } from "@/core/config";
import { getManageDb } from "@/core/db/manage";
import {
  catalogs,
  catalogTables,
  commits,
  datasets,
  fieldDefinitions,
  physicalRegistry,
  runs,
  tableFields,
  users,
} from "@/core/db/schema/manage";
import { commitOutbox } from "@/core/db/schema/work";
import { getWorkDb } from "@/core/db/work";
import { createSystemId } from "@/core/ids";
import {
  createRawAndEnrichmentTables,
  dropStagingTables,
  loadRawRows,
  seedEnrichmentRows,
} from "@/core/physical";
import { ACCESS_COOKIE, issueAccessToken } from "@/core/security";
import { approveRows } from "@/modules/datasets/service";

/** Fields of the target table; the names are its columns in the target too. */
const FIELDS = [
  { name: "pub_id", dataType: "guid", typeParams: {}, isId: true },
  { name: "title", dataType: "text", typeParams: {}, isId: false },
  { name: "amount", dataType: "long", typeParams: {}, isId: false },
  { name: "active", dataType: "bool", typeParams: {}, isId: false },
  {
    name: "seen_at",
    dataType: "date",
    typeParams: { with_time: true },
    isId: false,
  },
  {
    name: "geom_wkt",
    dataType: "wkt",
    typeParams: { geometry_type: "any" },
    isId: false,
  },
] as const;

export type PublishValues = Partial<
  Record<(typeof FIELDS)[number]["name"], string | null>
>;

export type StoredPublishRow = {
  row_id: string;
  commit_id: string | null;
  entity_status: string;
  is_started: boolean;
  is_published: boolean;
  publish_error: string | null;
};

async function* emptyRows(count: number): AsyncGenerator<string[]> {
  for (let index = 0; index < count; index += 1) {
    yield await Promise.resolve([String(index)]);
  }
}

/**
 * A Dataset whose rows were all sent to approval, with its catalog, one target
 * table and a user who may approve. `dispose` removes everything.
 */
export async function createPublishFixture(input: {
  rows: PublishValues[];
  sdeOwner?: string;
  sdePassword?: string;
}) {
  const manage = getManageDb();
  const ids = {
    user: createSystemId("USR"),
    catalog: createSystemId("CAT"),
    table: createSystemId("CTB"),
    dataset: createSystemId("DST"),
  };
  const suffix = ids.table.slice(-10).toLowerCase();
  const tableKey = `t${suffix}`;
  await manage.insert(users).values({
    id: ids.user,
    email: `it-pub-${suffix}@example.com`,
    passwordHash: "x",
    displayName: "IT publish",
    isSuperAdmin: true,
  });
  const name = `it-pub-${suffix}`;
  await manage
    .insert(catalogs)
    .values({ id: ids.catalog, key: name, displayName: name, alias: name });
  await manage.insert(catalogTables).values({
    id: ids.table,
    catalogId: ids.catalog,
    key: tableKey,
    displayName: tableKey,
    alias: tableKey,
    sdeOwner: input.sdeOwner ?? "",
    sdePassword: input.sdePassword ?? "",
  });
  const definitions = FIELDS.map((field) => ({
    id: createSystemId("FLD"),
    key: `${field.name}_${suffix}`,
    labelHe: field.name,
    status: "approved",
    proposedBy: ids.user,
    isSystem: field.isId,
    decidedBy: ids.user,
    decidedAt: new Date(),
  }));
  await manage.insert(fieldDefinitions).values(definitions);
  await manage.insert(tableFields).values(
    FIELDS.map((field, index) => ({
      id: createSystemId("TFD"),
      catalogId: ids.catalog,
      catalogTableId: ids.table,
      fieldDefinitionId: definitions[index]?.id ?? "",
      dataType: field.dataType,
      typeParams: field.typeParams,
      physicalName: field.name,
      fillMode: "manual",
      isId: field.isId,
      sortOrder: index,
    })),
  );

  const text = { pgType: "text", nullable: true };
  const pair = await createRawAndEnrichmentTables({
    suffix: ids.dataset.slice(-16).toLowerCase(),
    rawColumns: [{ physicalName: "f_1", ...text }],
    enrichmentColumns: FIELDS.map((field) => ({
      physicalName: field.name,
      ...text,
    })),
  });
  await loadRawRows({
    physicalName: pair.rawPhysicalName,
    sourceColumns: ["f_1"],
    columns: [{ physicalName: "f_1", ...text }],
    rows: emptyRows(input.rows.length),
  });
  await seedEnrichmentRows({
    rawPhysicalName: pair.rawPhysicalName,
    enrichmentPhysicalName: pair.enrichmentPhysicalName,
    refIdPrefix: ids.dataset,
  });
  await manage.insert(datasets).values({
    id: ids.dataset,
    catalogId: ids.catalog,
    name,
    rawColumns: [{ source_name: "f_1", physical_name: "f_1", pg_type: "text" }],
    workColumns: FIELDS.map((field) => ({ name: field.name })),
    createdBy: ids.user,
  });
  await manage.insert(physicalRegistry).values([
    {
      id: pair.rawRegistryId,
      datasetId: ids.dataset,
      kind: "raw",
      physicalName: pair.rawPhysicalName,
    },
    {
      id: pair.enrichmentRegistryId,
      datasetId: ids.dataset,
      kind: "enrichment",
      physicalName: pair.enrichmentPhysicalName,
    },
  ]);

  const workTable = pair.enrichmentPhysicalName;
  const table = sql.identifier(workTable);
  const seeded = await getWorkDb().execute<{ row_id: string }>(
    sql`SELECT row_id FROM ${table} ORDER BY row_id`,
  );
  const rowIds = seeded.rows.map((row) => row.row_id);
  for (const [index, rowId] of rowIds.entries()) {
    const values = { pub_id: randomUUID(), ...input.rows[index] };
    const sets = Object.entries(values).map(
      ([column, value]) => sql`${sql.identifier(column)} = ${value}`,
    );
    await getWorkDb().execute(
      sql`UPDATE ${table} SET ${sql.join(sets, sql`, `)}, target_table_id = ${ids.table},
            sent_by = ${ids.user}, sent_at = now(), entity_status = 'sent'
          WHERE row_id = ${rowId}`,
    );
  }

  const token = await issueAccessToken(
    { sub: ids.user, tokenVersion: 0 },
    loadConfig().authJwtSecret,
  );
  const request = new Request("http://localhost/", {
    headers: { cookie: `${ACCESS_COOKIE}=${token}` },
  });

  return {
    ids,
    tableKey,
    workTable,
    rowIds,
    request,
    approve(
      selected: string[] = rowIds,
      idempotencyKey: string = randomUUID(),
    ) {
      return approveRows(
        { request, datasetId: ids.dataset, idempotencyKey },
        { row_ids: selected },
      );
    },
    async stored(): Promise<StoredPublishRow[]> {
      const result = await getWorkDb().execute<StoredPublishRow>(
        sql`SELECT row_id, commit_id, entity_status, publish_error,
                   publish_started_at IS NOT NULL AS is_started,
                   published_at IS NOT NULL AS is_published
            FROM ${table} ORDER BY row_id`,
      );
      return result.rows;
    },
    async dispose(): Promise<void> {
      await dropStagingTables([workTable, pair.rawPhysicalName]);
      await getWorkDb()
        .delete(commitOutbox)
        .where(eq(commitOutbox.catalogId, ids.catalog));
      await manage.delete(commits).where(eq(commits.catalogId, ids.catalog));
      await manage.delete(runs).where(eq(runs.createdBy, ids.user));
      await manage.delete(datasets).where(eq(datasets.id, ids.dataset));
      await manage
        .delete(tableFields)
        .where(eq(tableFields.catalogId, ids.catalog));
      await manage
        .delete(catalogTables)
        .where(eq(catalogTables.catalogId, ids.catalog));
      await manage
        .delete(fieldDefinitions)
        .where(eq(fieldDefinitions.proposedBy, ids.user));
      await manage.delete(catalogs).where(eq(catalogs.id, ids.catalog));
      await manage.delete(users).where(eq(users.id, ids.user));
    },
  };
}

export type PublishFixture = Awaited<ReturnType<typeof createPublishFixture>>;
