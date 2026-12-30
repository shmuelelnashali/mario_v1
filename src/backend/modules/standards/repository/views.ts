import "server-only";

import { and, asc, desc, eq, inArray, max } from "drizzle-orm";

import {
  catalogViewVersions,
  catalogViews,
  fieldDefinitions,
  tableFields,
  type CatalogViewFieldRef,
  type CatalogViewSourceColumn,
} from "@/core/db/schema/manage";
import type {
  CatalogViewEntityStatus,
  CatalogViewStreamStatus,
} from "../schemas";
import {
  db,
  mapTableField,
  type ManageClient,
  type TableFieldRow,
} from "./shared";

export type CatalogViewRow = {
  id: string;
  catalog_id: string;
  name: string;
  created_at: Date;
  updated_at: Date;
};

export type CatalogViewVersionRow = {
  id: string;
  view_id: string;
  catalog_id: string;
  version_number: number;
  alias: string;
  description: string | null;
  sql_text: string;
  geometry_field_key: string;
  table_ids: string[];
  fields: CatalogViewFieldRef[];
  entity_status: CatalogViewEntityStatus | null;
  stream_status: CatalogViewStreamStatus | null;
  created_at: Date;
  created_by: string | null;
};

function mapView(row: typeof catalogViews.$inferSelect): CatalogViewRow {
  return {
    id: row.id,
    catalog_id: row.catalogId,
    name: row.name,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

function mapVersion(
  row: typeof catalogViewVersions.$inferSelect,
): CatalogViewVersionRow {
  return {
    id: row.id,
    view_id: row.viewId,
    catalog_id: row.catalogId,
    version_number: row.versionNumber,
    alias: row.alias,
    description: row.description,
    sql_text: row.sqlText,
    geometry_field_key: row.geometryFieldKey,
    table_ids: row.tableIds,
    fields: row.fields,
    entity_status: row.entityStatus as CatalogViewEntityStatus | null,
    stream_status: row.streamStatus as CatalogViewStreamStatus | null,
    created_at: row.createdAt,
    created_by: row.createdBy,
  };
}

/** Fields of the given tables with their library key, whatever the definition status. */
export async function listViewSourceFields(
  input: { catalogId: string; tableIds: readonly string[] },
  client?: ManageClient,
): Promise<(TableFieldRow & { field_key: string })[]> {
  const rows = await db(client)
    .select({ field: tableFields, fieldKey: fieldDefinitions.key })
    .from(tableFields)
    .innerJoin(
      fieldDefinitions,
      eq(tableFields.fieldDefinitionId, fieldDefinitions.id),
    )
    .where(
      and(
        eq(tableFields.catalogId, input.catalogId),
        inArray(tableFields.catalogTableId, [...input.tableIds]),
      ),
    )
    .orderBy(asc(tableFields.catalogTableId), asc(tableFields.sortOrder));
  return rows.map((row) => ({
    ...mapTableField(row.field),
    field_key: row.fieldKey,
  }));
}

/** Every query of a catalog with only its newest version. */
export async function listLatestViewsForCatalog(
  catalogId: string,
  client?: ManageClient,
): Promise<{ view: CatalogViewRow; version: CatalogViewVersionRow }[]> {
  const latestIds = db(client)
    .selectDistinctOn([catalogViewVersions.viewId], {
      id: catalogViewVersions.id,
    })
    .from(catalogViewVersions)
    .where(eq(catalogViewVersions.catalogId, catalogId))
    .orderBy(
      asc(catalogViewVersions.viewId),
      desc(catalogViewVersions.versionNumber),
    );
  const rows = await db(client)
    .select({ view: catalogViews, version: catalogViewVersions })
    .from(catalogViews)
    .innerJoin(
      catalogViewVersions,
      eq(catalogViewVersions.viewId, catalogViews.id),
    )
    .where(
      and(
        eq(catalogViews.catalogId, catalogId),
        inArray(catalogViewVersions.id, latestIds),
      ),
    )
    .orderBy(asc(catalogViews.name), asc(catalogViews.id));
  return rows.map((row) => ({
    view: mapView(row.view),
    version: mapVersion(row.version),
  }));
}

export async function findViewById(
  input: { catalogId: string; viewId: string },
  client?: ManageClient,
): Promise<CatalogViewRow | null> {
  const rows = await db(client)
    .select()
    .from(catalogViews)
    .where(
      and(
        eq(catalogViews.id, input.viewId),
        eq(catalogViews.catalogId, input.catalogId),
      ),
    )
    .limit(1);
  return rows[0] ? mapView(rows[0]) : null;
}

export async function listVersionsForView(
  input: { catalogId: string; viewId: string },
  client?: ManageClient,
): Promise<CatalogViewVersionRow[]> {
  const rows = await db(client)
    .select()
    .from(catalogViewVersions)
    .where(
      and(
        eq(catalogViewVersions.viewId, input.viewId),
        eq(catalogViewVersions.catalogId, input.catalogId),
      ),
    )
    .orderBy(
      desc(catalogViewVersions.versionNumber),
      desc(catalogViewVersions.id),
    );
  return rows.map(mapVersion);
}

/**
 * Appends the next version to the group named `name`, creating the group when
 * missing. The upsert locks the group row, so concurrent saves in the same
 * transaction scope get consecutive version numbers.
 */
export async function appendViewVersion(
  input: {
    newViewId: string;
    versionId: string;
    catalogId: string;
    name: string;
    alias: string;
    description: string | null;
    sqlText: string;
    geometryFieldKey: string;
    tableIds: string[];
    fields: CatalogViewFieldRef[];
    sourceColumns: CatalogViewSourceColumn[];
    createdBy: string;
  },
  client: ManageClient,
): Promise<{ view: CatalogViewRow; version: CatalogViewVersionRow }> {
  const [view] = await client
    .insert(catalogViews)
    .values({
      id: input.newViewId,
      catalogId: input.catalogId,
      name: input.name,
    })
    .onConflictDoUpdate({
      target: [catalogViews.catalogId, catalogViews.name],
      set: { updatedAt: new Date() },
    })
    .returning();
  if (!view) {
    throw new Error("appendViewVersion returned no view");
  }
  const [latest] = await client
    .select({ number: max(catalogViewVersions.versionNumber) })
    .from(catalogViewVersions)
    .where(eq(catalogViewVersions.viewId, view.id));
  const [version] = await client
    .insert(catalogViewVersions)
    .values({
      id: input.versionId,
      viewId: view.id,
      catalogId: input.catalogId,
      versionNumber: (latest?.number ?? 0) + 1,
      alias: input.alias,
      description: input.description,
      sqlText: input.sqlText,
      geometryFieldKey: input.geometryFieldKey,
      tableIds: input.tableIds,
      fields: input.fields,
      sourceColumns: input.sourceColumns,
      createdBy: input.createdBy,
    })
    .returning();
  if (!version) {
    throw new Error("appendViewVersion returned no version");
  }
  return { view: mapView(view), version: mapVersion(version) };
}

/**
 * Removes one version and drops the group once it is empty. Locking the group
 * row serializes this with concurrent saves of the same query.
 */
export async function deleteViewVersion(
  input: { catalogId: string; viewId: string; versionId: string },
  client: ManageClient,
): Promise<boolean> {
  const group = and(
    eq(catalogViews.id, input.viewId),
    eq(catalogViews.catalogId, input.catalogId),
  );
  const [view] = await client
    .select({ id: catalogViews.id })
    .from(catalogViews)
    .where(group)
    .for("update");
  if (!view) {
    return false;
  }
  const deleted = await client
    .delete(catalogViewVersions)
    .where(
      and(
        eq(catalogViewVersions.id, input.versionId),
        eq(catalogViewVersions.viewId, input.viewId),
      ),
    )
    .returning({ id: catalogViewVersions.id });
  if (deleted.length === 0) {
    return false;
  }
  const [remaining] = await client
    .select({ id: catalogViewVersions.id })
    .from(catalogViewVersions)
    .where(eq(catalogViewVersions.viewId, input.viewId))
    .limit(1);
  if (remaining) {
    await client
      .update(catalogViews)
      .set({ updatedAt: new Date() })
      .where(group);
  } else {
    await client.delete(catalogViews).where(group);
  }
  return true;
}

export async function findVersionById(
  input: { catalogId: string; viewId: string; versionId: string },
  client?: ManageClient,
): Promise<CatalogViewVersionRow | null> {
  const rows = await db(client)
    .select()
    .from(catalogViewVersions)
    .where(
      and(
        eq(catalogViewVersions.id, input.versionId),
        eq(catalogViewVersions.viewId, input.viewId),
        eq(catalogViewVersions.catalogId, input.catalogId),
      ),
    )
    .limit(1);
  return rows[0] ? mapVersion(rows[0]) : null;
}
