/**
 * A table route that disagrees with the row's table. Routes only ever assign
 * rows that have no table; a row assigned by hand (or by the hierarchy) keeps
 * its table, and gets this warning when the first route that matches it
 * points elsewhere. A warning: the row may still be sent.
 * Pure. Docs (Hebrew): docs/validation.md
 */
import "server-only";

import {
  evaluateConditions,
  type ConditionsV1,
} from "@/modules/catalog/public";

import type { ValidationIssue } from "./types";

/** The grid's column for the row's target table. */
const TARGET_TABLE_FIELD = "target_table_id";

/** An active route, in the order routes are tried. */
export type RouteCheck = {
  tableId: string;
  /** The table's display name, for the message. */
  tableName: string;
  routeName: string | null;
  conditions: ConditionsV1;
};

/** The warning, or null when the row is unassigned or no route disagrees. */
export function routeIssue(input: {
  routes: readonly RouteCheck[];
  targetTableId: string | null;
  conditionRow: Record<string, string>;
}): ValidationIssue | null {
  if (!input.targetTableId) return null;
  const chosen = input.routes.find((route) =>
    evaluateConditions(input.conditionRow, route.conditions),
  );
  if (!chosen || chosen.tableId === input.targetTableId) return null;
  return {
    field: TARGET_TABLE_FIELD,
    check: "route",
    severity: "warning",
    reason: "route_mismatch",
    limit: chosen.tableName,
    ...(chosen.routeName ? { value: chosen.routeName } : {}),
  };
}
