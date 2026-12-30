import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

import { fieldRules, rules } from "@/core/db/schema/manage";

import {
  db,
  mapRule,
  type ManageClient,
  type RuleAction,
  type RuleRow,
  type RuleType,
} from "./shared";

export async function listRules(
  filter: { action?: RuleAction },
  client?: ManageClient,
): Promise<RuleRow[]> {
  const rows = await db(client)
    .select()
    .from(rules)
    .where(filter.action ? eq(rules.action, filter.action) : undefined)
    .orderBy(asc(rules.name));
  return rows.map(mapRule);
}

export async function findRuleById(
  id: string,
  client?: ManageClient,
): Promise<RuleRow | null> {
  const rows = await db(client)
    .select()
    .from(rules)
    .where(eq(rules.id, id))
    .limit(1);
  return rows[0] ? mapRule(rows[0]) : null;
}

/** The single shared `required` rule, when it exists. */
export async function findRuleByType(
  type: RuleType,
  client?: ManageClient,
): Promise<RuleRow | null> {
  const rows = await db(client)
    .select()
    .from(rules)
    .where(eq(rules.type, type))
    .orderBy(asc(rules.createdAt))
    .limit(1);
  return rows[0] ? mapRule(rows[0]) : null;
}

export async function listDistinctCatalogIdsForRule(
  ruleId: string,
  client?: ManageClient,
): Promise<string[]> {
  const rows = await db(client)
    .selectDistinct({ catalogId: fieldRules.catalogId })
    .from(fieldRules)
    .where(eq(fieldRules.ruleId, ruleId));
  return rows.map((row) => row.catalogId);
}

export async function countLinksForRule(
  ruleId: string,
  client?: ManageClient,
): Promise<number> {
  const rows = await db(client)
    .select({ count: sql<number>`count(*)::int` })
    .from(fieldRules)
    .where(eq(fieldRules.ruleId, ruleId));
  return rows[0]?.count ?? 0;
}

export async function insertRule(
  input: {
    id: string;
    name: string;
    description: string | null;
    action: RuleAction;
    type: RuleType;
    transformKey: string | null;
    defaultParams: Record<string, unknown>;
    applicableTypes: string[];
  },
  client?: ManageClient,
): Promise<RuleRow> {
  const rows = await db(client)
    .insert(rules)
    .values({
      id: input.id,
      name: input.name,
      description: input.description,
      action: input.action,
      type: input.type,
      transformKey: input.transformKey,
      defaultParams: input.defaultParams,
      applicableTypes: input.applicableTypes,
    })
    .returning();
  const row = rows[0];
  if (!row) throw new Error("insertRule returned no row");
  return mapRule(row);
}

export async function updateRule(
  input: {
    id: string;
    expectedRowVersion: number;
    name?: string;
    description?: string | null;
    transformKey?: string;
    defaultParams?: Record<string, unknown>;
    applicableTypes?: string[];
  },
  client?: ManageClient,
): Promise<RuleRow | null> {
  const patch: Record<string, unknown> = {
    rowVersion: input.expectedRowVersion + 1,
    updatedAt: new Date(),
  };
  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (input.transformKey !== undefined) patch.transformKey = input.transformKey;
  if (input.defaultParams !== undefined) {
    patch.defaultParams = input.defaultParams;
  }
  if (input.applicableTypes !== undefined) {
    patch.applicableTypes = input.applicableTypes;
  }
  const rows = await db(client)
    .update(rules)
    .set(patch)
    .where(
      and(
        eq(rules.id, input.id),
        eq(rules.rowVersion, input.expectedRowVersion),
      ),
    )
    .returning();
  return rows[0] ? mapRule(rows[0]) : null;
}

export async function deleteRule(
  id: string,
  client?: ManageClient,
): Promise<boolean> {
  const rows = await db(client)
    .delete(rules)
    .where(eq(rules.id, id))
    .returning({ id: rules.id });
  return rows.length > 0;
}
