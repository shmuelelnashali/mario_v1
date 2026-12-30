import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { tableRoutes } from "@/core/db/schema/manage";
import type { ConditionsV1 } from "@/modules/catalog/public";

import {
  db,
  mapTableRoute,
  type ManageClient,
  type TableRouteRow,
} from "./shared";

export async function listTableRoutes(
  catalogId: string,
  client?: ManageClient,
): Promise<TableRouteRow[]> {
  const rows = await db(client)
    .select()
    .from(tableRoutes)
    .where(eq(tableRoutes.catalogId, catalogId))
    .orderBy(asc(tableRoutes.rank), asc(tableRoutes.id));
  return rows.map(mapTableRoute);
}

export async function findTableRouteById(
  input: { catalogId: string; id: string },
  client?: ManageClient,
): Promise<TableRouteRow | null> {
  const rows = await db(client)
    .select()
    .from(tableRoutes)
    .where(
      and(
        eq(tableRoutes.id, input.id),
        eq(tableRoutes.catalogId, input.catalogId),
      ),
    )
    .limit(1);
  return rows[0] ? mapTableRoute(rows[0]) : null;
}

export async function insertTableRoute(
  input: {
    id: string;
    catalogId: string;
    catalogTableId: string;
    name: string | null;
    description: string | null;
    conditions: ConditionsV1;
    rank: number;
    isActive: boolean;
  },
  client?: ManageClient,
): Promise<TableRouteRow> {
  const rows = await db(client).insert(tableRoutes).values(input).returning();
  const row = rows[0];
  if (!row) throw new Error("insertTableRoute returned no row");
  return mapTableRoute(row);
}

export async function updateTableRoute(
  input: {
    id: string;
    catalogId: string;
    expectedRowVersion: number;
    catalogTableId?: string;
    name?: string | null;
    description?: string | null;
    conditions?: ConditionsV1;
    rank?: number;
    isActive?: boolean;
  },
  client?: ManageClient,
): Promise<TableRouteRow | null> {
  const patch: Record<string, unknown> = {
    rowVersion: input.expectedRowVersion + 1,
    updatedAt: new Date(),
  };
  if (input.catalogTableId !== undefined) {
    patch.catalogTableId = input.catalogTableId;
  }
  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (input.conditions !== undefined) patch.conditions = input.conditions;
  if (input.rank !== undefined) patch.rank = input.rank;
  if (input.isActive !== undefined) patch.isActive = input.isActive;
  const rows = await db(client)
    .update(tableRoutes)
    .set(patch)
    .where(
      and(
        eq(tableRoutes.id, input.id),
        eq(tableRoutes.catalogId, input.catalogId),
        eq(tableRoutes.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning();
  return rows[0] ? mapTableRoute(rows[0]) : null;
}

export async function deleteTableRoute(
  input: { catalogId: string; id: string },
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(tableRoutes)
    .where(
      and(
        eq(tableRoutes.id, input.id),
        eq(tableRoutes.catalogId, input.catalogId),
      ),
    )
    .returning({ id: tableRoutes.id });
  return rows.length > 0;
}
