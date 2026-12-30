import "server-only";

import type { ManageDb } from "@/core/db/manage";
import { getManageDb } from "@/core/db/manage";
import type { ManageTx } from "@/core/db/uow";
import type { ConditionsV1 } from "@/modules/catalog/public";

export type ManageClient = ManageDb | ManageTx;

export type RuleAction = "fill" | "check";
export type RuleType =
  | "transform"
  | "required"
  | "range"
  | "regex"
  | "length"
  | "forbidden"
  | "unique";
export type FillSourceKind =
  "rule" | "fixed" | "list_value" | "field" | "raw_field" | "bool";

export type RuleRow = {
  id: string;
  name: string;
  description: string | null;
  action: RuleAction;
  type: RuleType;
  transform_key: string | null;
  default_params: Record<string, unknown>;
  applicable_types: string[];
  row_version: number;
  created_at: Date;
  updated_at: Date;
};

export type FieldRuleRow = {
  id: string;
  catalog_id: string;
  table_field_id: string;
  action: RuleAction;
  rule_id: string | null;
  source_kind: FillSourceKind | null;
  params: Record<string, unknown>;
  conditions: ConditionsV1;
  rank: number;
  write_mode: "only_empty" | "overwrite" | null;
  severity: "error" | "warning" | null;
  is_active: boolean;
  row_version: number;
  created_at: Date;
  updated_at: Date;
};

export type TableRouteRow = {
  id: string;
  catalog_id: string;
  catalog_table_id: string;
  name: string | null;
  description: string | null;
  conditions: ConditionsV1;
  rank: number;
  is_active: boolean;
  row_version: number;
  created_at: Date;
  updated_at: Date;
};

export function db(client?: ManageClient): ManageClient {
  return client ?? getManageDb();
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asConditions(value: unknown): ConditionsV1 {
  return (Array.isArray(value) ? value : []) as ConditionsV1;
}

export function mapRule(row: {
  id: string;
  name: string;
  description: string | null;
  action: string;
  type: string;
  transformKey: string | null;
  defaultParams: unknown;
  applicableTypes: string[];
  rowVersion: number;
  createdAt: Date;
  updatedAt: Date;
}): RuleRow {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    action: row.action as RuleAction,
    type: row.type as RuleType,
    transform_key: row.transformKey,
    default_params: asObject(row.defaultParams),
    applicable_types: row.applicableTypes,
    row_version: row.rowVersion,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapFieldRule(row: {
  id: string;
  catalogId: string;
  tableFieldId: string;
  action: string;
  ruleId: string | null;
  sourceKind: string | null;
  params: unknown;
  conditions: unknown;
  rank: number;
  writeMode: string | null;
  severity: string | null;
  isActive: boolean;
  rowVersion: number;
  createdAt: Date;
  updatedAt: Date;
}): FieldRuleRow {
  return {
    id: row.id,
    catalog_id: row.catalogId,
    table_field_id: row.tableFieldId,
    action: row.action as RuleAction,
    rule_id: row.ruleId,
    source_kind: row.sourceKind as FillSourceKind | null,
    params: asObject(row.params),
    conditions: asConditions(row.conditions),
    rank: row.rank,
    write_mode: row.writeMode as FieldRuleRow["write_mode"],
    severity: row.severity as FieldRuleRow["severity"],
    is_active: row.isActive,
    row_version: row.rowVersion,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapTableRoute(row: {
  id: string;
  catalogId: string;
  catalogTableId: string;
  name: string | null;
  description: string | null;
  conditions: unknown;
  rank: number;
  isActive: boolean;
  rowVersion: number;
  createdAt: Date;
  updatedAt: Date;
}): TableRouteRow {
  return {
    id: row.id,
    catalog_id: row.catalogId,
    catalog_table_id: row.catalogTableId,
    name: row.name,
    description: row.description,
    conditions: asConditions(row.conditions),
    rank: row.rank,
    is_active: row.isActive,
    row_version: row.rowVersion,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}
