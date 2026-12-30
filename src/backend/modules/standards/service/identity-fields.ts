import "server-only";

import { createSystemId } from "@/core/ids";
import { linkDefaultRequired } from "@/modules/rules/public";

import * as repository from "../repository";
import type { ManageClient } from "../repository";
import { ensureSystemApprovedField } from "./fields";

/**
 * Give a target table its single guid `is_id` field, named `<table.key>_id`.
 * Pass the caller's transaction so the table and its identity field commit together.
 */
export async function ensureIdentityFieldForTable(input: {
  catalogId: string;
  table: { id: string; key: string; displayName: string };
  actorUserId: string;
  client?: ManageClient;
}): Promise<void> {
  const { catalogId, table, actorUserId, client } = input;
  const existing = await repository.listFieldsForTable(
    { catalogId, catalogTableId: table.id },
    client,
  );
  if (existing.some((field) => field.is_id)) return;

  const key = `${table.key}_id`;
  const fieldDef = await ensureSystemApprovedField({
    key,
    labelHe: `${table.displayName} ID`,
    description: "System identity field",
    actorUserId,
  });

  const field = await repository.insertTableField(
    {
      id: createSystemId("TFD"),
      catalogId,
      catalogTableId: table.id,
      fieldDefinitionId: fieldDef.id,
      dataType: "guid",
      typeParams: {},
      physicalName: key,
      fillMode: "manual",
      isId: true,
      sortOrder: -1,
      parentFieldId: null,
      depth: 0,
      parentDepth: -1,
    },
    client,
  );
  // Required, like every field a table gets.
  await linkDefaultRequired({ catalogId, tableFieldId: field.id }, client);
}
