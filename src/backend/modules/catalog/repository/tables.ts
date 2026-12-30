import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

import { catalogTables } from "@/core/db/schema/manage";

import {
  db,
  mapCatalogTable,
  type CatalogTableRow,
  type ManageClient,
} from "./shared";

export async function listActiveTablesForCatalog(
  catalogId: string,
  client?: ManageClient,
): Promise<CatalogTableRow[]> {
  return listTablesForCatalog({ catalogId, includeArchived: false }, client);
}

export async function listTablesForCatalog(
  input: { catalogId: string; includeArchived: boolean },
  client?: ManageClient,
): Promise<CatalogTableRow[]> {
  const rows = await db(client)
    .select()
    .from(catalogTables)
    .where(
      input.includeArchived
        ? eq(catalogTables.catalogId, input.catalogId)
        : and(
            eq(catalogTables.catalogId, input.catalogId),
            eq(catalogTables.isActive, true),
          ),
    )
    .orderBy(asc(catalogTables.displayName));
  return rows.map(mapCatalogTable);
}

export async function findTable(
  input: { catalogId: string; tableId: string },
  client?: ManageClient,
): Promise<CatalogTableRow | null> {
  const rows = await db(client)
    .select()
    .from(catalogTables)
    .where(
      and(
        eq(catalogTables.id, input.tableId),
        eq(catalogTables.catalogId, input.catalogId),
      ),
    )
    .limit(1);
  return rows[0] ? mapCatalogTable(rows[0]) : null;
}

export async function insertTable(
  input: {
    id: string;
    catalogId: string;
    key: string;
    alias: string;
    displayName: string;
    description: string | null;
    sdeOwner: string;
    sdePassword: string;
  },
  client?: ManageClient,
): Promise<CatalogTableRow> {
  const rows = await db(client)
    .insert(catalogTables)
    .values({
      id: input.id,
      catalogId: input.catalogId,
      key: input.key,
      alias: input.alias,
      displayName: input.displayName,
      description: input.description,
      sdeOwner: input.sdeOwner,
      sdePassword: input.sdePassword,
    })
    .returning();
  const row = rows[0];
  if (!row) {
    throw new Error("insertTable returned no row");
  }
  return mapCatalogTable(row);
}

export async function updateTable(
  input: {
    catalogId: string;
    tableId: string;
    expectedRowVersion: number;
    alias?: string;
    displayName?: string;
    description?: string | null;
    sdeOwner?: string;
    sdePassword?: string;
  },
  client?: ManageClient,
): Promise<CatalogTableRow | null> {
  const patch: {
    alias?: string;
    displayName?: string;
    description?: string | null;
    sdeOwner?: string;
    sdePassword?: string;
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
  if (input.sdeOwner !== undefined) {
    patch.sdeOwner = input.sdeOwner;
  }
  if (input.sdePassword !== undefined) {
    patch.sdePassword = input.sdePassword;
  }
  if (input.description !== undefined) {
    patch.description = input.description;
  }

  const rows = await db(client)
    .update(catalogTables)
    .set(patch)
    .where(
      and(
        eq(catalogTables.id, input.tableId),
        eq(catalogTables.catalogId, input.catalogId),
        eq(catalogTables.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning();
  return rows[0] ? mapCatalogTable(rows[0]) : null;
}

export async function archiveTable(
  input: { catalogId: string; tableId: string; expectedRowVersion?: number },
  client?: ManageClient,
): Promise<CatalogTableRow | null> {
  const conditions = [
    eq(catalogTables.id, input.tableId),
    eq(catalogTables.catalogId, input.catalogId),
    eq(catalogTables.isActive, true),
  ];
  if (input.expectedRowVersion !== undefined) {
    conditions.push(eq(catalogTables.rowVersion, input.expectedRowVersion));
  }
  const rows = await db(client)
    .update(catalogTables)
    .set({
      isActive: false,
      rowVersion: sql`${catalogTables.rowVersion} + 1`,
      updatedAt: new Date(),
    })
    .where(and(...conditions))
    .returning();
  return rows[0] ? mapCatalogTable(rows[0]) : null;
}
