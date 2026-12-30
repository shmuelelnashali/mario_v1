/**
 * Snapshot sections for rules (pure).
 */

import "server-only";

import type { ConditionsV1 } from "@/modules/catalog/public";

export type SnapshotTableRoute = {
  table_key: string;
  name: string | null;
  conditions: ConditionsV1;
  rank: number;
  is_active: boolean;
};

export type SnapshotFieldRule = {
  table_key: string;
  field_key: string;
  action: string;
  rule_id: string | null;
  source_kind: string | null;
  params: Record<string, unknown>;
  conditions: ConditionsV1;
  rank: number;
  write_mode: string | null;
  severity: string | null;
  is_active: boolean;
};

export type SnapshotRule = {
  id: string;
  name: string;
  description: string | null;
  action: string;
  type: string;
  transform_key: string | null;
  default_params: Record<string, unknown>;
  applicable_types: string[];
};

export type SnapshotRulesBuildInput = {
  /** In the order routes are tried (rank, then id), as the repository lists them. */
  tableRoutes: ReadonlyArray<{
    catalog_table_id: string;
    name: string | null;
    conditions: ConditionsV1;
    rank: number;
    is_active: boolean;
  }>;
  fieldRules: ReadonlyArray<{
    table_field_id: string;
    action: string;
    rule_id: string | null;
    source_kind: string | null;
    params: Record<string, unknown>;
    conditions: ConditionsV1;
    rank: number;
    write_mode: string | null;
    severity: string | null;
    is_active: boolean;
  }>;
  rules: ReadonlyArray<SnapshotRule>;
  tableKeyById: Map<string, string>;
  fieldKeyByFieldId: Map<string, string>;
  fieldTableIdByFieldId: Map<string, string>;
};

function fieldRuleSortKey(link: SnapshotFieldRule): string {
  return [
    link.table_key,
    link.field_key,
    link.action,
    String(link.rank).padStart(6, "0"),
    link.rule_id ?? link.source_kind ?? "",
  ].join(".");
}

function buildLinkedRules<T extends { id: string }>(
  linkRuleIds: Iterable<string>,
  rules: ReadonlyArray<T>,
): T[] {
  const wanted = new Set(linkRuleIds);
  return [...rules]
    .filter((rule) => wanted.has(rule.id))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function buildSnapshotRuleSections(input: SnapshotRulesBuildInput): {
  table_routes: SnapshotTableRoute[];
  field_rules: SnapshotFieldRule[];
  rules: SnapshotRule[];
} {
  const table_routes: SnapshotTableRoute[] = input.tableRoutes
    .map((route) => ({
      table_key:
        input.tableKeyById.get(route.catalog_table_id) ??
        route.catalog_table_id,
      name: route.name,
      conditions: route.conditions,
      rank: route.rank,
      is_active: route.is_active,
    }))
    // Stable: on equal rank the order they came in (by id, as the routing
    // run reads them), so the route warning picks the route routing would.
    .sort((a, b) => a.rank - b.rank);

  const field_rules: SnapshotFieldRule[] = input.fieldRules
    .map((link) => {
      const tableId =
        input.fieldTableIdByFieldId.get(link.table_field_id) ?? "";
      return {
        table_key: input.tableKeyById.get(tableId) ?? tableId,
        field_key:
          input.fieldKeyByFieldId.get(link.table_field_id) ??
          link.table_field_id,
        action: link.action,
        rule_id: link.rule_id,
        source_kind: link.source_kind,
        params: link.params,
        conditions: link.conditions,
        rank: link.rank,
        write_mode: link.write_mode,
        severity: link.severity,
        is_active: link.is_active,
      };
    })
    .sort((a, b) => fieldRuleSortKey(a).localeCompare(fieldRuleSortKey(b)));

  const linkedRuleIds = input.fieldRules.flatMap((link) =>
    link.rule_id ? [link.rule_id] : [],
  );

  return {
    table_routes,
    field_rules,
    rules: buildLinkedRules(linkedRuleIds, input.rules),
  };
}
