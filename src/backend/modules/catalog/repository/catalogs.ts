import "server-only";

import { and, asc, count, eq, inArray, sql } from "drizzle-orm";

import {
  datasets,
  catalogs,
  catalogTables,
  teamCatalogs,
  teams,
} from "@/core/db/schema/manage";

import {
  db,
  mapCatalog,
  type CatalogRow,
  type ManageClient,
  type TeamRefRow,
} from "./shared";

export async function listCatalogs(
  input: { includeArchived: boolean },
  client?: ManageClient,
): Promise<CatalogRow[]> {
  const base = db(client).select().from(catalogs);
  const rows = await (
    input.includeArchived ? base : base.where(eq(catalogs.isActive, true))
  ).orderBy(asc(catalogs.displayName));
  return rows.map(mapCatalog);
}

export async function listCatalogsByIds(
  input: { ids: readonly string[]; includeArchived: boolean },
  client?: ManageClient,
): Promise<CatalogRow[]> {
  if (input.ids.length === 0) {
    return [];
  }
  const rows = await db(client)
    .select()
    .from(catalogs)
    .where(
      input.includeArchived
        ? inArray(catalogs.id, [...input.ids])
        : and(
            eq(catalogs.isActive, true),
            inArray(catalogs.id, [...input.ids]),
          ),
    )
    .orderBy(asc(catalogs.displayName));
  return rows.map(mapCatalog);
}

export async function findCatalogById(
  catalogId: string,
  client?: ManageClient,
): Promise<CatalogRow | null> {
  const rows = await db(client)
    .select()
    .from(catalogs)
    .where(eq(catalogs.id, catalogId))
    .limit(1);
  return rows[0] ? mapCatalog(rows[0]) : null;
}

export async function insertCatalog(
  input: {
    id: string;
    key: string;
    alias: string;
    displayName: string;
    description: string | null;
  },
  client?: ManageClient,
): Promise<CatalogRow> {
  const rows = await db(client)
    .insert(catalogs)
    .values({
      id: input.id,
      key: input.key,
      alias: input.alias,
      displayName: input.displayName,
      description: input.description,
    })
    .returning();
  const row = rows[0];
  if (!row) {
    throw new Error("insertCatalog returned no row");
  }
  return mapCatalog(row);
}

export async function updateCatalog(
  input: {
    id: string;
    expectedRowVersion: number;
    alias?: string;
    displayName?: string;
    description?: string | null;
  },
  client?: ManageClient,
): Promise<CatalogRow | null> {
  const patch: {
    alias?: string;
    displayName?: string;
    description?: string | null;
    rowVersion: number;
    updatedAt: Date;
  } = {
    rowVersion: input.expectedRowVersion + 1,
    updatedAt: new Date(),
  };
  if (input.alias !== undefined) {
    patch.alias = input.alias;
  }
  if (input.displayName !== undefined) {
    patch.displayName = input.displayName;
  }
  if (input.description !== undefined) {
    patch.description = input.description;
  }

  const rows = await db(client)
    .update(catalogs)
    .set(patch)
    .where(
      and(
        eq(catalogs.id, input.id),
        eq(catalogs.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning();
  return rows[0] ? mapCatalog(rows[0]) : null;
}

export async function archiveCatalog(
  input: { id: string; expectedRowVersion?: number },
  client?: ManageClient,
): Promise<CatalogRow | null> {
  const conditions = [eq(catalogs.id, input.id), eq(catalogs.isActive, true)];
  if (input.expectedRowVersion !== undefined) {
    conditions.push(eq(catalogs.rowVersion, input.expectedRowVersion));
  }
  const rows = await db(client)
    .update(catalogs)
    .set({
      isActive: false,
      rowVersion: sql`${catalogs.rowVersion} + 1`,
      updatedAt: new Date(),
    })
    .where(and(...conditions))
    .returning();
  return rows[0] ? mapCatalog(rows[0]) : null;
}

export async function countActiveTablesForCatalog(
  catalogId: string,
  client?: ManageClient,
): Promise<number> {
  const rows = await db(client)
    .select({ value: count() })
    .from(catalogTables)
    .where(
      and(
        eq(catalogTables.catalogId, catalogId),
        eq(catalogTables.isActive, true),
      ),
    );
  return Number(rows[0]?.value ?? 0);
}

export async function countTablesForCatalog(
  catalogId: string,
  client?: ManageClient,
): Promise<number> {
  const rows = await db(client)
    .select({ value: count() })
    .from(catalogTables)
    .where(eq(catalogTables.catalogId, catalogId));
  return Number(rows[0]?.value ?? 0);
}

export async function countTeamLinksForCatalog(
  catalogId: string,
  client?: ManageClient,
): Promise<number> {
  const rows = await db(client)
    .select({ value: count() })
    .from(teamCatalogs)
    .where(eq(teamCatalogs.catalogId, catalogId));
  return Number(rows[0]?.value ?? 0);
}

export async function countDatasetsForCatalog(
  catalogId: string,
  client?: ManageClient,
): Promise<number> {
  const rows = await db(client)
    .select({ value: count() })
    .from(datasets)
    .where(eq(datasets.catalogId, catalogId));
  return Number(rows[0]?.value ?? 0);
}

export async function deleteCatalogById(
  catalogId: string,
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(catalogs)
    .where(eq(catalogs.id, catalogId))
    .returning({ id: catalogs.id });
  return rows.length > 0;
}

export async function listTeamRefsForCatalogs(
  catalogIds: readonly string[],
  client?: ManageClient,
): Promise<Map<string, TeamRefRow[]>> {
  const result = new Map<string, TeamRefRow[]>();
  for (const id of catalogIds) {
    result.set(id, []);
  }
  if (catalogIds.length === 0) {
    return result;
  }
  const rows = await db(client)
    .select({
      catalogId: teamCatalogs.catalogId,
      teamId: teams.id,
      teamName: teams.name,
    })
    .from(teamCatalogs)
    .innerJoin(teams, eq(teams.id, teamCatalogs.teamId))
    .where(inArray(teamCatalogs.catalogId, [...catalogIds]))
    .orderBy(asc(teams.name));

  for (const row of rows) {
    const list = result.get(row.catalogId) ?? [];
    list.push({ id: row.teamId, name: row.teamName });
    result.set(row.catalogId, list);
  }
  return result;
}
