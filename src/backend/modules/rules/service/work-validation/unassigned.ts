/**
 * A row with no target table yet, checked against each table on its own: a
 * field is marked only when it fails in every table that has it. A field
 * required in "buildings" but optional in "roads" is not marked, since the
 * row may still go to "roads".
 * Pure. Docs (Hebrew): docs/validation.md §1.2א
 */
import "server-only";

import type { ValidationIssue } from "./types";
import type { ValidationCheck } from "./value-checks";

function issueKey(issue: ValidationIssue): string {
  return JSON.stringify([
    issue.field,
    issue.rule_id,
    issue.check,
    issue.severity,
    issue.reason,
    issue.limit,
    issue.count,
    issue.message,
  ]);
}

/**
 * `checksByTable` holds each table's checks; `tablesByField` which tables
 * have each field. `run` checks one cell (null when it passes).
 */
export function unassignedIssues(input: {
  checksByTable: ReadonlyMap<string, readonly ValidationCheck[]>;
  tablesByField: ReadonlyMap<string, readonly string[]>;
  run: (check: ValidationCheck) => ValidationIssue | null;
}): ValidationIssue[] {
  const failedIn = new Map<string, Set<string>>();
  const byField = new Map<string, Map<string, ValidationIssue>>();
  for (const [tableId, checks] of input.checksByTable) {
    for (const check of checks) {
      const issue = input.run(check);
      if (!issue) continue;
      const tables = failedIn.get(issue.field) ?? new Set<string>();
      tables.add(tableId);
      failedIn.set(issue.field, tables);
      const issues =
        byField.get(issue.field) ?? new Map<string, ValidationIssue>();
      issues.set(issueKey(issue), issue);
      byField.set(issue.field, issues);
    }
  }
  const kept: ValidationIssue[] = [];
  for (const [field, issues] of byField) {
    const failed = failedIn.get(field) ?? new Set<string>();
    const having = input.tablesByField.get(field) ?? [...failed];
    if (having.every((tableId) => failed.has(tableId))) {
      kept.push(...issues.values());
    }
  }
  return kept;
}
