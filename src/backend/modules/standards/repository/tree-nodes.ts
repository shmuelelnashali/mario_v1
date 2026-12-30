import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import { tableFieldNodes } from "@/core/db/schema/manage";

import {
  db,
  mapTableFieldNode,
  type ManageClient,
  type TableFieldNodeRow,
} from "./shared";

export async function listNodesForField(
  tableFieldId: string,
  client?: ManageClient,
): Promise<TableFieldNodeRow[]> {
  const rows = await db(client)
    .select()
    .from(tableFieldNodes)
    .where(eq(tableFieldNodes.tableFieldId, tableFieldId))
    .orderBy(asc(tableFieldNodes.sortOrder));
  return rows.map(mapTableFieldNode);
}

export async function listNodesForFields(
  tableFieldIds: readonly string[],
  client?: ManageClient,
): Promise<TableFieldNodeRow[]> {
  if (tableFieldIds.length === 0) return [];
  const rows = await db(client)
    .select()
    .from(tableFieldNodes)
    .where(inArray(tableFieldNodes.tableFieldId, [...tableFieldIds]));
  return rows.map(mapTableFieldNode);
}

export async function findNodeById(
  nodeId: string,
  client?: ManageClient,
): Promise<TableFieldNodeRow | null> {
  const rows = await db(client)
    .select()
    .from(tableFieldNodes)
    .where(eq(tableFieldNodes.id, nodeId))
    .limit(1);
  return rows[0] ? mapTableFieldNode(rows[0]) : null;
}

export async function insertNode(
  input: {
    id: string;
    tableFieldId: string;
    valueId: string;
    parentFieldId: string | null;
    parentNodeId: string | null;
    sortOrder: number;
  },
  client?: ManageClient,
): Promise<TableFieldNodeRow> {
  const rows = await db(client)
    .insert(tableFieldNodes)
    .values({
      id: input.id,
      tableFieldId: input.tableFieldId,
      valueId: input.valueId,
      parentFieldId: input.parentFieldId,
      parentNodeId: input.parentNodeId,
      sortOrder: input.sortOrder,
    })
    .returning();
  const row = rows[0];
  if (!row) throw new Error("insertNode returned no row");
  return mapTableFieldNode(row);
}

export async function updateNode(
  input: {
    id: string;
    expectedRowVersion: number;
    parentFieldId?: string | null;
    parentNodeId?: string | null;
    sortOrder?: number;
  },
  client?: ManageClient,
): Promise<TableFieldNodeRow | null> {
  const patch: Record<string, unknown> = {
    rowVersion: input.expectedRowVersion + 1,
    updatedAt: new Date(),
  };
  if (input.parentFieldId !== undefined)
    patch.parentFieldId = input.parentFieldId;
  if (input.parentNodeId !== undefined) patch.parentNodeId = input.parentNodeId;
  if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
  const rows = await db(client)
    .update(tableFieldNodes)
    .set(patch)
    .where(
      and(
        eq(tableFieldNodes.id, input.id),
        eq(tableFieldNodes.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning();
  return rows[0] ? mapTableFieldNode(rows[0]) : null;
}

export async function deleteNode(
  input: { nodeId: string; expectedRowVersion: number },
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(tableFieldNodes)
    .where(
      and(
        eq(tableFieldNodes.id, input.nodeId),
        eq(tableFieldNodes.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning({ id: tableFieldNodes.id });
  return rows.length > 0;
}
