import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { fieldRules, tableFields } from "@/core/db/schema/manage";
import type { ConditionsV1 } from "@/modules/catalog/public";

import {
  db,
  mapFieldRule,
  type FieldRuleRow,
  type FillSourceKind,
  type ManageClient,
  type RuleAction,
} from "./shared";

const ORDER = [asc(fieldRules.rank), asc(fieldRules.id)] as const;

export async function listFieldRulesForCatalog(
  input: {
    catalogId: string;
    action?: RuleAction;
    catalogTableId?: string;
    tableFieldId?: string;
  },
  client?: ManageClient,
): Promise<FieldRuleRow[]> {
  const conditions = [eq(fieldRules.catalogId, input.catalogId)];
  if (input.action) conditions.push(eq(fieldRules.action, input.action));
  if (input.tableFieldId) {
    conditions.push(eq(fieldRules.tableFieldId, input.tableFieldId));
  }
  if (input.catalogTableId) {
    const rows = await db(client)
      .select({ link: fieldRules })
      .from(fieldRules)
      .innerJoin(tableFields, eq(tableFields.id, fieldRules.tableFieldId))
      .where(
        and(
          ...conditions,
          eq(tableFields.catalogTableId, input.catalogTableId),
        ),
      )
      .orderBy(...ORDER);
    return rows.map((row) => mapFieldRule(row.link));
  }
  const rows = await db(client)
    .select()
    .from(fieldRules)
    .where(and(...conditions))
    .orderBy(...ORDER);
  return rows.map(mapFieldRule);
}

export async function findFieldRuleById(
  input: { catalogId: string; id: string },
  client?: ManageClient,
): Promise<FieldRuleRow | null> {
  const rows = await db(client)
    .select()
    .from(fieldRules)
    .where(
      and(
        eq(fieldRules.id, input.id),
        eq(fieldRules.catalogId, input.catalogId),
      ),
    )
    .limit(1);
  return rows[0] ? mapFieldRule(rows[0]) : null;
}

export async function insertFieldRule(
  input: {
    id: string;
    catalogId: string;
    tableFieldId: string;
    action: RuleAction;
    ruleId: string | null;
    sourceKind: FillSourceKind | null;
    params: Record<string, unknown>;
    conditions: ConditionsV1;
    rank: number;
    writeMode: FieldRuleRow["write_mode"];
    severity: FieldRuleRow["severity"];
    isActive: boolean;
  },
  client?: ManageClient,
): Promise<FieldRuleRow> {
  const rows = await db(client).insert(fieldRules).values(input).returning();
  const row = rows[0];
  if (!row) throw new Error("insertFieldRule returned no row");
  return mapFieldRule(row);
}

export async function updateFieldRule(
  input: {
    id: string;
    catalogId: string;
    expectedRowVersion: number;
    ruleId?: string;
    params?: Record<string, unknown>;
    conditions?: ConditionsV1;
    rank?: number;
    writeMode?: "only_empty" | "overwrite";
    severity?: "error" | "warning";
    isActive?: boolean;
  },
  client?: ManageClient,
): Promise<FieldRuleRow | null> {
  const patch: Record<string, unknown> = {
    rowVersion: input.expectedRowVersion + 1,
    updatedAt: new Date(),
  };
  if (input.ruleId !== undefined) patch.ruleId = input.ruleId;
  if (input.params !== undefined) patch.params = input.params;
  if (input.conditions !== undefined) patch.conditions = input.conditions;
  if (input.rank !== undefined) patch.rank = input.rank;
  if (input.writeMode !== undefined) patch.writeMode = input.writeMode;
  if (input.severity !== undefined) patch.severity = input.severity;
  if (input.isActive !== undefined) patch.isActive = input.isActive;
  const rows = await db(client)
    .update(fieldRules)
    .set(patch)
    .where(
      and(
        eq(fieldRules.id, input.id),
        eq(fieldRules.catalogId, input.catalogId),
        eq(fieldRules.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning();
  return rows[0] ? mapFieldRule(rows[0]) : null;
}

export async function deleteFieldRule(
  input: { catalogId: string; id: string },
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(fieldRules)
    .where(
      and(
        eq(fieldRules.id, input.id),
        eq(fieldRules.catalogId, input.catalogId),
      ),
    )
    .returning({ id: fieldRules.id });
  return rows.length > 0;
}
