/**
 * Validation results on a work row: the failed checks the server stores in
 * `validation_issues`, and the status column derived from them.
 * Docs (Hebrew): docs/validation.md
 */
import type { ValidationIssue } from "@/shared/api/generated";

export type { ValidationIssue };

/** Hidden row field: the row's failed checks (null = not checked). */
const VALIDATION_ISSUES_COLUMN = "validation_issues";

/** Grid column: 'error' / 'warning' / 'ok', or null when not checked. */
export const VALIDATION_STATUS_COLUMN = "validation_status";

export type ValidationStatus = "error" | "warning" | "ok";

function isIssue(value: unknown): value is ValidationIssue {
  if (!value || typeof value !== "object") return false;
  const issue = value as Partial<ValidationIssue>;
  return (
    typeof issue.field === "string" &&
    typeof issue.reason === "string" &&
    (issue.severity === "error" || issue.severity === "warning")
  );
}

/** The failed checks a row carries; [] when none (or never checked). */
export function rowIssues(row: Record<string, unknown> | undefined) {
  const raw = row?.[VALIDATION_ISSUES_COLUMN];
  return Array.isArray(raw) ? raw.filter(isIssue) : [];
}

/** The failed checks of one cell. */
export function cellIssues(
  row: Record<string, unknown> | undefined,
  fieldKey: string,
): ValidationIssue[] {
  return rowIssues(row).filter((issue) => issue.field === fieldKey);
}

/** The worst severity among the issues, or null when there are none. */
export function worstSeverity(
  issues: readonly ValidationIssue[],
): ValidationIssue["severity"] | null {
  if (issues.some((issue) => issue.severity === "error")) return "error";
  return issues.length > 0 ? "warning" : null;
}

export function isValidationStatus(value: unknown): value is ValidationStatus {
  return value === "error" || value === "warning" || value === "ok";
}
