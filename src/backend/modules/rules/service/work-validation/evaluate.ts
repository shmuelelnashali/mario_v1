/**
 * The validation engine: which checks apply (from the catalog's standard
 * snapshot), and what one work row fails. An assigned row gets the system
 * checks, its table's `check` field rules and the route warning; a row with
 * no table yet is checked against each table on its own (`./unassigned`).
 * Pure — no IO; the duplicate counts "unique" needs are handed in.
 * Docs (Hebrew): docs/validation.md
 */
import "server-only";

import { createHash } from "node:crypto";

import { evaluateConditions } from "@/modules/catalog/public";
import {
  canAssignTable,
  type StandardSnapshot,
  type TableTree,
} from "@/modules/standards/public";

import { conditionRow } from "../condition-row";
import { routeIssue, type RouteCheck } from "./route-check";
import { systemChecks, type TableFieldInfo } from "./system-checks";
import type { ValidationIssue } from "./types";
import { unassignedIssues } from "./unassigned";
import {
  runCheck,
  type DuplicateLookup,
  type RowToCheck,
  type RuleCheckType,
  type ValidationCheck,
} from "./value-checks";

export type {
  DuplicateLookup,
  RowToCheck,
  ValidationCheck,
} from "./value-checks";

/**
 * Bumped when what the engine checks changes without the rules changing,
 * so every Dataset's stored results turn stale and are checked again.
 */
const ENGINE_VERSION = 2;

/** The `check` field rules of each target table, by table id. */
export type ValidationChecksByTable = Map<string, ValidationCheck[]>;

/** Everything a row is checked against, compiled once per run. */
export type ValidationPlan = {
  checks: ValidationChecksByTable;
  /** Each table's fields, for the system checks. */
  fieldsByTable: ReadonlyMap<string, readonly TableFieldInfo[]>;
  /** Which tables have each field (work column): unassigned rows. */
  tablesByField: ReadonlyMap<string, readonly string[]>;
  routes: readonly RouteCheck[];
};

const RUNNABLE_CHECKS = new Set<string>([
  "required",
  "range",
  "length",
  "regex",
  "forbidden",
  "unique",
]);

function isSeverity(value: string): value is ValidationIssue["severity"] {
  return value === "error" || value === "warning";
}

type CheckSnapshot = Pick<
  StandardSnapshot,
  "tables" | "fields" | "field_rules" | "rules" | "table_routes"
>;

/** A `check` field rule as the check it runs; null when it runs none. */
function checkOf(
  link: CheckSnapshot["field_rules"][number],
  maps: {
    tableIdByKey: Map<string, string>;
    columnByField: Map<string, CheckSnapshot["fields"][number]>;
    ruleById: Map<string, CheckSnapshot["rules"][number]>;
  },
): ValidationCheck | null {
  if (link.action !== "check" || !link.is_active || !link.rule_id) return null;
  const tableId = maps.tableIdByKey.get(link.table_key);
  const field = maps.columnByField.get(
    `${link.table_key}\u0000${link.field_key}`,
  );
  const rule = maps.ruleById.get(link.rule_id);
  if (!tableId || !field || !rule) return null;
  const severity = link.severity ?? "error";
  if (!RUNNABLE_CHECKS.has(rule.type) || !isSeverity(severity)) return null;
  return {
    tableId,
    fieldKey: field.physical_name,
    dataType: field.data_type,
    ruleId: rule.id,
    checkType: rule.type as RuleCheckType,
    severity,
    params: { ...rule.default_params, ...link.params },
    conditions: link.conditions,
  };
}

/** The `check` field rules of every target table, from the catalog's snapshot. */
export function compileChecks(
  snapshot: Pick<CheckSnapshot, "tables" | "fields" | "field_rules" | "rules">,
): ValidationChecksByTable {
  const maps = {
    tableIdByKey: new Map(
      snapshot.tables.map((t) => [t.table_key, t.table_id]),
    ),
    columnByField: new Map(
      snapshot.fields.map((f) => [`${f.table_key}\u0000${f.field_key}`, f]),
    ),
    ruleById: new Map(snapshot.rules.map((r) => [r.id, r])),
  };
  const byTable: ValidationChecksByTable = new Map();
  for (const link of snapshot.field_rules) {
    const check = checkOf(link, maps);
    if (!check?.tableId) continue;
    const checks = byTable.get(check.tableId) ?? [];
    checks.push(check);
    byTable.set(check.tableId, checks);
  }
  return byTable;
}

function fieldsOf(snapshot: CheckSnapshot) {
  const tableIdByKey = new Map(
    snapshot.tables.map((t) => [t.table_key, t.table_id]),
  );
  const fieldsByTable = new Map<string, TableFieldInfo[]>();
  const tablesByField = new Map<string, string[]>();
  const identityByTable = new Map<string, string>();
  for (const field of snapshot.fields) {
    const tableId = tableIdByKey.get(field.table_key);
    if (!tableId) continue;
    const fields = fieldsByTable.get(tableId) ?? [];
    fields.push({
      fieldKey: field.physical_name,
      dataType: field.data_type,
      typeParams: field.type_params,
      isId: field.is_id,
    });
    fieldsByTable.set(tableId, fields);
    const tables = tablesByField.get(field.physical_name) ?? [];
    tables.push(tableId);
    tablesByField.set(field.physical_name, tables);
    if (field.is_id) identityByTable.set(tableId, field.physical_name);
  }
  return { fieldsByTable, tablesByField, identityByTable };
}

/**
 * The active routes, by rank. Given the Dataset's work columns, a route to a
 * table whose id field the Dataset lacks is left out, as routing does.
 */
function routesOf(
  snapshot: CheckSnapshot,
  identityByTable: ReadonlyMap<string, string>,
  workFieldKeys: readonly string[] | undefined,
): RouteCheck[] {
  const tableByKey = new Map(snapshot.tables.map((t) => [t.table_key, t]));
  const canAssign = (tableId: string) =>
    !workFieldKeys || canAssignTable(identityByTable, tableId, workFieldKeys);
  return [...snapshot.table_routes]
    .filter((route) => route.is_active)
    .sort((a, b) => a.rank - b.rank)
    .flatMap((route) => {
      const table = tableByKey.get(route.table_key);
      if (!table || !canAssign(table.table_id)) return [];
      return [
        {
          tableId: table.table_id,
          tableName: table.name,
          routeName: route.name,
          conditions: route.conditions,
        },
      ];
    });
}

/** What rows of this catalog are checked against (`workFieldKeys`: the Dataset's). */
export function compilePlan(
  snapshot: CheckSnapshot,
  workFieldKeys?: readonly string[],
): ValidationPlan {
  const { fieldsByTable, tablesByField, identityByTable } = fieldsOf(snapshot);
  return {
    checks: compileChecks(snapshot),
    fieldsByTable,
    tablesByField,
    routes: routesOf(snapshot, identityByTable, workFieldKeys),
  };
}

/**
 * A short digest of everything the catalog checks. A Dataset whose last
 * validate run has another digest was checked against other rules.
 */
export function checksFingerprint(snapshot: CheckSnapshot): string {
  const plan = compilePlan(snapshot);
  const sorted = <T>(map: ReadonlyMap<string, T>) =>
    [...map].sort(([a], [b]) => a.localeCompare(b));
  return createHash("sha256")
    .update(
      JSON.stringify([
        ENGINE_VERSION,
        sorted(plan.checks),
        sorted(plan.fieldsByTable),
        plan.routes,
      ]),
    )
    .digest("hex")
    .slice(0, 16);
}

/** True when the catalog has anything to check: a rule, a field, a route. */
export function hasChecks(snapshot: CheckSnapshot): boolean {
  const plan = compilePlan(snapshot);
  return (
    plan.checks.size > 0 ||
    plan.routes.length > 0 ||
    [...plan.fieldsByTable.values()].some((fields) =>
      fields.some((field) => !field.isId),
    )
  );
}

type EvaluateInput = {
  plan: ValidationPlan;
  row: RowToCheck;
  duplicates: DuplicateLookup;
  /** The hierarchy of each target table, by id: where a level may stay empty. */
  trees?: ReadonlyMap<string, TableTree>;
  /** Trimmed WKT values PostGIS rejects (`listInvalidWkt`). */
  badGeometries?: ReadonlySet<string>;
};

function assignedIssues(
  input: EvaluateInput,
  tableId: string,
  conditionRow: Record<string, string>,
): ValidationIssue[] {
  const { plan, row, duplicates } = input;
  const tree = input.trees?.get(tableId);
  const issues = systemChecks({
    fields: row.fields,
    tableFields: plan.fieldsByTable.get(tableId) ?? [],
    tree,
    badGeometries: input.badGeometries,
  });
  for (const check of plan.checks.get(tableId) ?? []) {
    if (!evaluateConditions(conditionRow, check.conditions)) continue;
    const issue = runCheck(check, row, { duplicates, tree });
    if (issue) issues.push(issue);
  }
  const route = routeIssue({
    routes: plan.routes,
    targetTableId: tableId,
    conditionRow,
  });
  return route ? [...issues, route] : issues;
}

/**
 * What a row fails: [] when it passes everything. A row with no target table
 * is left unchecked (null) only when no table has a check.
 */
export function evaluateRow(input: EvaluateInput): ValidationIssue[] | null {
  const tableId = input.row.target_table_id;
  const values = conditionRow({
    fields: input.row.fields,
    raw: input.row.raw,
    targetTableId: input.row.target_table_id,
  });
  if (tableId) return assignedIssues(input, tableId, values);
  if (input.plan.checks.size === 0) return null;
  return unassignedIssues({
    checksByTable: input.plan.checks,
    tablesByField: input.plan.tablesByField,
    run: (check) => {
      if (!evaluateConditions(values, check.conditions)) return null;
      // Unassigned rows count their duplicates among themselves.
      return runCheck({ ...check, tableId: null }, input.row, {
        duplicates: input.duplicates,
        tree: input.trees?.get(check.tableId ?? ""),
      });
    },
  });
}

/** The geometry values of assigned rows, for PostGIS to judge (trimmed). */
export function geometryValues(
  plan: ValidationPlan,
  rows: readonly RowToCheck[],
): string[] {
  const values = new Set<string>();
  for (const row of rows) {
    if (!row.target_table_id) continue;
    for (const field of plan.fieldsByTable.get(row.target_table_id) ?? []) {
      if (field.dataType !== "wkt") continue;
      const value = (row.fields[field.fieldKey] ?? "").trim();
      if (value) values.add(value);
    }
  }
  return [...values];
}

/**
 * The unique checks: the only ones that read other rows. Each table's, and
 * once more as run on the unassigned rows (table null), without repeats.
 */
export function uniqueChecks(
  checks: ValidationChecksByTable,
): ValidationCheck[] {
  const unique = [...checks.values()]
    .flat()
    .filter((c) => c.checkType === "unique");
  const unassigned = new Map<string, ValidationCheck>();
  for (const check of unique) {
    unassigned.set(check.fieldKey, { ...check, tableId: null });
  }
  return [...unique, ...unassigned.values()];
}
