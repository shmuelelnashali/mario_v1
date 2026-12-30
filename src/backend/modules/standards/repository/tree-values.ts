import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import { tableFieldValues } from "@/core/db/schema/manage";

import {
  db,
  mapTableFieldValue,
  type ManageClient,
  type TableFieldValueRow,
  type ValueStatus,
} from "./shared";

export async function listValuesForField(
  tableFieldId: string,
  client?: ManageClient,
): Promise<TableFieldValueRow[]> {
  const rows = await db(client)
    .select()
    .from(tableFieldValues)
    .where(eq(tableFieldValues.tableFieldId, tableFieldId))
    .orderBy(asc(tableFieldValues.code));
  return rows.map(mapTableFieldValue);
}

export async function listValuesForFields(
  tableFieldIds: readonly string[],
  client?: ManageClient,
): Promise<TableFieldValueRow[]> {
  if (tableFieldIds.length === 0) return [];
  const rows = await db(client)
    .select()
    .from(tableFieldValues)
    .where(inArray(tableFieldValues.tableFieldId, [...tableFieldIds]));
  return rows.map(mapTableFieldValue);
}

export async function findValueById(
  valueId: string,
  client?: ManageClient,
): Promise<TableFieldValueRow | null> {
  const rows = await db(client)
    .select()
    .from(tableFieldValues)
    .where(eq(tableFieldValues.id, valueId))
    .limit(1);
  return rows[0] ? mapTableFieldValue(rows[0]) : null;
}

export async function insertValue(
  input: {
    id: string;
    tableFieldId: string;
    code: string;
    labelHe: string;
    status?: ValueStatus;
  },
  client?: ManageClient,
): Promise<TableFieldValueRow> {
  const rows = await db(client)
    .insert(tableFieldValues)
    .values({
      id: input.id,
      tableFieldId: input.tableFieldId,
      code: input.code,
      labelHe: input.labelHe,
      status: input.status ?? "active",
    })
    .returning();
  const row = rows[0];
  if (!row) throw new Error("insertValue returned no row");
  return mapTableFieldValue(row);
}

export async function updateValue(
  input: {
    id: string;
    expectedRowVersion: number;
    code?: string;
    labelHe?: string;
    status?: ValueStatus;
  },
  client?: ManageClient,
): Promise<TableFieldValueRow | null> {
  const patch: Record<string, unknown> = {
    rowVersion: input.expectedRowVersion + 1,
    updatedAt: new Date(),
  };
  if (input.code !== undefined) patch.code = input.code;
  if (input.labelHe !== undefined) patch.labelHe = input.labelHe;
  if (input.status !== undefined) patch.status = input.status;
  const rows = await db(client)
    .update(tableFieldValues)
    .set(patch)
    .where(
      and(
        eq(tableFieldValues.id, input.id),
        eq(tableFieldValues.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning();
  return rows[0] ? mapTableFieldValue(rows[0]) : null;
}

export async function deleteValue(
  input: { valueId: string; expectedRowVersion: number },
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(tableFieldValues)
    .where(
      and(
        eq(tableFieldValues.id, input.valueId),
        eq(tableFieldValues.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning({ id: tableFieldValues.id });
  return rows.length > 0;
}
