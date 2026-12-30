import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { tableFields } from "@/core/db/schema/manage";

import {
  db,
  mapTableField,
  type FillMode,
  type ManageClient,
  type TableFieldRow,
} from "./shared";
import type { DataType } from "../schemas";

export async function listFieldsForCatalog(
  catalogId: string,
  client?: ManageClient,
): Promise<TableFieldRow[]> {
  const rows = await db(client)
    .select()
    .from(tableFields)
    .where(eq(tableFields.catalogId, catalogId))
    .orderBy(asc(tableFields.catalogTableId), asc(tableFields.sortOrder));
  return rows.map(mapTableField);
}

export async function listFieldsForTable(
  input: { catalogId: string; catalogTableId: string },
  client?: ManageClient,
): Promise<TableFieldRow[]> {
  const rows = await db(client)
    .select()
    .from(tableFields)
    .where(
      and(
        eq(tableFields.catalogId, input.catalogId),
        eq(tableFields.catalogTableId, input.catalogTableId),
      ),
    )
    .orderBy(asc(tableFields.sortOrder));
  return rows.map(mapTableField);
}

export async function findTableFieldById(
  fieldId: string,
  client?: ManageClient,
): Promise<TableFieldRow | null> {
  const rows = await db(client)
    .select()
    .from(tableFields)
    .where(eq(tableFields.id, fieldId))
    .limit(1);
  return rows[0] ? mapTableField(rows[0]) : null;
}

export async function insertTableField(
  input: {
    id: string;
    catalogId: string;
    catalogTableId: string;
    fieldDefinitionId: string;
    dataType: DataType;
    typeParams: Record<string, unknown>;
    physicalName: string;
    fillMode: FillMode;
    isId: boolean;
    sortOrder: number;
    parentFieldId: string | null;
    depth: number;
    parentDepth: number;
  },
  client?: ManageClient,
): Promise<TableFieldRow> {
  const rows = await db(client)
    .insert(tableFields)
    .values({
      id: input.id,
      catalogId: input.catalogId,
      catalogTableId: input.catalogTableId,
      fieldDefinitionId: input.fieldDefinitionId,
      dataType: input.dataType,
      typeParams: input.typeParams,
      physicalName: input.physicalName,
      fillMode: input.fillMode,
      isId: input.isId,
      sortOrder: input.sortOrder,
      parentFieldId: input.parentFieldId,
      depth: input.depth,
      parentDepth: input.parentDepth,
    })
    .returning();
  const row = rows[0];
  if (!row) throw new Error("insertTableField returned no row");
  return mapTableField(row);
}

export async function updateTableField(
  input: {
    id: string;
    expectedRowVersion: number;
    dataType?: DataType;
    typeParams?: Record<string, unknown>;
    physicalName?: string;
    fillMode?: FillMode;
    sortOrder?: number;
    parentFieldId?: string | null;
    depth?: number;
    parentDepth?: number;
  },
  client?: ManageClient,
): Promise<TableFieldRow | null> {
  const patch: Record<string, unknown> = {
    rowVersion: input.expectedRowVersion + 1,
    updatedAt: new Date(),
  };
  if (input.dataType !== undefined) patch.dataType = input.dataType;
  if (input.typeParams !== undefined) patch.typeParams = input.typeParams;
  if (input.physicalName !== undefined) patch.physicalName = input.physicalName;
  if (input.fillMode !== undefined) patch.fillMode = input.fillMode;
  if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
  if (input.parentFieldId !== undefined)
    patch.parentFieldId = input.parentFieldId;
  if (input.depth !== undefined) patch.depth = input.depth;
  if (input.parentDepth !== undefined) patch.parentDepth = input.parentDepth;

  const rows = await db(client)
    .update(tableFields)
    .set(patch)
    .where(
      and(
        eq(tableFields.id, input.id),
        eq(tableFields.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning();
  return rows[0] ? mapTableField(rows[0]) : null;
}

export async function deleteTableField(
  input: { fieldId: string; expectedRowVersion: number },
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(tableFields)
    .where(
      and(
        eq(tableFields.id, input.fieldId),
        eq(tableFields.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning({ id: tableFields.id });
  return rows.length > 0;
}
