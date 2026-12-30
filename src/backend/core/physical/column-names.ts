import "server-only";

/**
 * Column-name rules for Dataset work tables (stg_enr_*): one source for the DDL
 * guard (identifiers.ts) and the standards write/publish checks.
 */

/** Postgres-safe identifier: lowercase letter, then up to 62 [a-z0-9_]. */
export const PHYSICAL_COLUMN_NAME_PATTERN = /^[a-z][a-z0-9_]{0,62}$/;

/** System columns of a work table — a standard field must never reuse these names. */
export const RESERVED_WRK_COLUMNS: ReadonlySet<string> = new Set([
  "row_id",
  // Staging columns shared with, or hidden behind, the raw table.
  "mario_id",
  "mario_row_no",
  "mario_selected",
  "geom",
  "ref_id",
  "target_table_id",
  "instance_no",
  "row_version",
  "row_notes",
  "sent_by",
  "sent_at",
  "approved_by",
  "approved_at",
  "approval_note",
  "entity_status",
  // Publishing of an approved row (core/physical/work-publish.ts).
  "commit_id",
  "publish_started_at",
  "published_at",
  "publish_error",
  // Validation results: the failed checks, and the status derived from them.
  "validation_issues",
  "validation_status",
]);

/** Returns an error message, or null when the name is usable as a work column. */
export function physicalColumnNameProblem(name: string): string | null {
  if (!PHYSICAL_COLUMN_NAME_PATTERN.test(name)) {
    return "Must start with a lowercase letter and contain only a-z, 0-9, _ (max 63)";
  }
  if (RESERVED_WRK_COLUMNS.has(name)) {
    return `"${name}" is a reserved system column`;
  }
  return null;
}
