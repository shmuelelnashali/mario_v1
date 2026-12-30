import "server-only";

import {
  findRuleById,
  listFieldRulesForCatalog,
  listTableRoutesForCatalog,
} from "@/modules/rules/public";

import type { SnapshotRule } from "./snapshot-extras";
import type { SnapshotBuildInput } from "./snapshot";

async function loadLinkedRules(
  ruleIds: Iterable<string>,
): Promise<SnapshotRule[]> {
  const rules: SnapshotRule[] = [];
  for (const ruleId of new Set(ruleIds)) {
    const rule = await findRuleById(ruleId);
    if (!rule) continue;
    rules.push({
      id: rule.id,
      name: rule.name,
      description: rule.description,
      action: rule.action,
      type: rule.type,
      transform_key: rule.transform_key,
      default_params: rule.default_params,
      applicable_types: [...rule.applicable_types],
    });
  }
  return rules;
}

export async function loadSnapshotRules(
  catalogId: string,
): Promise<Pick<SnapshotBuildInput, "tableRoutes" | "fieldRules" | "rules">> {
  const [routeRows, fieldRuleRows] = await Promise.all([
    listTableRoutesForCatalog(catalogId),
    listFieldRulesForCatalog(catalogId),
  ]);

  const rules = await loadLinkedRules(
    fieldRuleRows.flatMap((link) => (link.rule_id ? [link.rule_id] : [])),
  );

  return {
    tableRoutes: routeRows.map((route) => ({
      catalog_table_id: route.catalog_table_id,
      name: route.name,
      conditions: route.conditions,
      rank: route.rank,
      is_active: route.is_active,
    })),
    fieldRules: fieldRuleRows.map((link) => ({
      table_field_id: link.table_field_id,
      action: link.action,
      rule_id: link.rule_id,
      source_kind: link.source_kind,
      params: link.params,
      conditions: link.conditions,
      rank: link.rank,
      write_mode: link.write_mode,
      severity: link.severity,
      is_active: link.is_active,
    })),
    rules,
  };
}
