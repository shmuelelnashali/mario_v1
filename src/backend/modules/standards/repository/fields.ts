import "server-only";

import { and, asc, eq, inArray, or } from "drizzle-orm";

import { fieldDefinitions } from "@/core/db/schema/manage";

import type { FieldDefinitionStatus } from "../schemas";
import {
  db,
  mapFieldDefinition,
  type FieldDefinitionRow,
  type ManageClient,
} from "./shared";

export async function listFieldDefinitions(
  input: {
    statuses?: readonly FieldDefinitionStatus[];
    proposedBy?: string;
    includeProposedByOrStatuses?: {
      proposedBy: string;
      statuses: readonly FieldDefinitionStatus[];
    };
  },
  client?: ManageClient,
): Promise<FieldDefinitionRow[]> {
  const conditions = [];
  if (input.statuses && input.statuses.length > 0) {
    conditions.push(inArray(fieldDefinitions.status, [...input.statuses]));
  }
  if (input.proposedBy) {
    conditions.push(eq(fieldDefinitions.proposedBy, input.proposedBy));
  }
  if (input.includeProposedByOrStatuses) {
    const { proposedBy, statuses } = input.includeProposedByOrStatuses;
    const visibility = or(
      eq(fieldDefinitions.proposedBy, proposedBy),
      inArray(fieldDefinitions.status, [...statuses]),
    );
    if (visibility) {
      conditions.push(visibility);
    }
  }

  const rows = await db(client)
    .select()
    .from(fieldDefinitions)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(fieldDefinitions.key));
  return rows.map(mapFieldDefinition);
}

export async function findFieldDefinitionById(
  id: string,
  client?: ManageClient,
): Promise<FieldDefinitionRow | null> {
  const rows = await db(client)
    .select()
    .from(fieldDefinitions)
    .where(eq(fieldDefinitions.id, id))
    .limit(1);
  return rows[0] ? mapFieldDefinition(rows[0]) : null;
}

export async function findFieldDefinitionByKey(
  key: string,
  client?: ManageClient,
): Promise<FieldDefinitionRow | null> {
  const rows = await db(client)
    .select()
    .from(fieldDefinitions)
    .where(eq(fieldDefinitions.key, key))
    .limit(1);
  return rows[0] ? mapFieldDefinition(rows[0]) : null;
}

export async function insertFieldDefinition(
  input: {
    id: string;
    key: string;
    labelHe: string;
    description: string | null;
    notes: string | null;
    status: FieldDefinitionStatus;
    proposedBy: string;
    proposedForCatalogId: string | null;
    isSystem: boolean;
    decidedBy?: string | null;
    decidedAt?: Date | null;
  },
  client?: ManageClient,
): Promise<FieldDefinitionRow> {
  const rows = await db(client)
    .insert(fieldDefinitions)
    .values({
      id: input.id,
      key: input.key,
      labelHe: input.labelHe,
      description: input.description,
      notes: input.notes,
      status: input.status,
      proposedBy: input.proposedBy,
      proposedForCatalogId: input.proposedForCatalogId,
      isSystem: input.isSystem,
      decidedBy: input.decidedBy ?? null,
      decidedAt: input.decidedAt ?? null,
    })
    .returning();
  const row = rows[0];
  if (!row) {
    throw new Error("insertFieldDefinition returned no row");
  }
  return mapFieldDefinition(row);
}

export async function updateFieldDefinition(
  input: {
    id: string;
    expectedRowVersion: number;
    key?: string;
    labelHe?: string;
    description?: string | null;
    notes?: string | null;
    status?: FieldDefinitionStatus;
    rejectionReason?: string | null;
    decidedBy?: string | null;
    decidedAt?: Date | null;
  },
  client?: ManageClient,
): Promise<FieldDefinitionRow | null> {
  const patch: {
    key?: string;
    labelHe?: string;
    description?: string | null;
    notes?: string | null;
    status?: string;
    rejectionReason?: string | null;
    decidedBy?: string | null;
    decidedAt?: Date | null;
    rowVersion: number;
    updatedAt: Date;
  } = {
    rowVersion: input.expectedRowVersion + 1,
    updatedAt: new Date(),
  };
  if (input.key !== undefined) {
    patch.key = input.key;
  }
  if (input.labelHe !== undefined) {
    patch.labelHe = input.labelHe;
  }
  if (input.description !== undefined) {
    patch.description = input.description;
  }
  if (input.notes !== undefined) {
    patch.notes = input.notes;
  }
  if (input.status !== undefined) {
    patch.status = input.status;
  }
  if (input.rejectionReason !== undefined) {
    patch.rejectionReason = input.rejectionReason;
  }
  if (input.decidedBy !== undefined) {
    patch.decidedBy = input.decidedBy;
  }
  if (input.decidedAt !== undefined) {
    patch.decidedAt = input.decidedAt;
  }

  const rows = await db(client)
    .update(fieldDefinitions)
    .set(patch)
    .where(
      and(
        eq(fieldDefinitions.id, input.id),
        eq(fieldDefinitions.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning();
  return rows[0] ? mapFieldDefinition(rows[0]) : null;
}

export async function listApprovedFieldDefinitions(
  client?: ManageClient,
): Promise<FieldDefinitionRow[]> {
  return listFieldDefinitions({ statuses: ["approved"] }, client);
}
