/**
 * The checks every assigned row gets and no one can switch off, always an
 * error: each value fits its field's type (a geometry for `wkt`), and each
 * value of a field with a list is allowed there, top-down along its hierarchy
 * path. A geometry is judged by PostGIS (handed in as `badGeometries`); the
 * code here only knows its WKT prefix. A manual edit of a bad type is already refused; these catch what
 * fills, raw-column fills and values typed before the row had a table write.
 * Pure. Docs (Hebrew): docs/validation.md
 */
import "server-only";

import {
  isValidValueForType,
  sanitizeAssignedPath,
  type DataType,
  type TableTree,
} from "@/modules/standards/public";

import type { ValidationIssue } from "./types";
import { MAX_ISSUE_VALUE } from "./value-checks";

/** A field of a target table, as the system checks read it. */
export type TableFieldInfo = {
  /** Work column (the field's physical name). */
  fieldKey: string;
  dataType: string;
  typeParams: Record<string, unknown>;
  isId: boolean;
};

function systemIssue(
  issue: Pick<ValidationIssue, "field" | "check" | "reason" | "limit">,
  value: string,
): ValidationIssue {
  return {
    ...issue,
    severity: "error",
    value: value.slice(0, MAX_ISSUE_VALUE),
  };
}

/** Whether the value fits the field's type; a geometry must also pass PostGIS. */
function fitsType(
  value: string,
  field: TableFieldInfo,
  badGeometries: ReadonlySet<string>,
): boolean {
  const dataType = field.dataType as DataType;
  if (!isValidValueForType(value, dataType, field.typeParams)) return false;
  return dataType !== "wkt" || !badGeometries.has(value);
}

function typeIssues(
  fields: Record<string, string | null>,
  tableFields: readonly TableFieldInfo[],
  badGeometries: ReadonlySet<string>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const field of tableFields) {
    // An id is the source's own key: stored as it came.
    if (field.isId) continue;
    const value = (fields[field.fieldKey] ?? "").trim();
    if (value === "") continue;
    if (fitsType(value, field, badGeometries)) continue;
    const dataType = field.dataType as DataType;
    issues.push(
      systemIssue(
        {
          field: field.fieldKey,
          check: "type",
          reason: dataType === "wkt" ? "bad_geometry" : "bad_type",
          limit: dataType,
        },
        value,
      ),
    );
  }
  return issues;
}

/** A level whose parent is wrong is reported, not the levels it clears below. */
function allowedIssues(
  fields: Record<string, string | null>,
  tree: TableTree,
): ValidationIssue[] {
  // Spaces alone are an empty cell, as for the type check.
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    values[key] = (value ?? "").trim();
  }
  return sanitizeAssignedPath({ tree, values }).warnedFields.map((fieldKey) =>
    systemIssue(
      { field: fieldKey, check: "allowed", reason: "not_allowed" },
      values[fieldKey] ?? "",
    ),
  );
}

/** What the row's values break in its own table; `tableFields` are that table's. */
export function systemChecks(input: {
  fields: Record<string, string | null>;
  tableFields: readonly TableFieldInfo[];
  tree: TableTree | undefined;
  /** Trimmed WKT values PostGIS rejects; none known when absent. */
  badGeometries?: ReadonlySet<string>;
}): ValidationIssue[] {
  return [
    ...typeIssues(
      input.fields,
      input.tableFields,
      input.badGeometries ?? new Set(),
    ),
    ...(input.tree ? allowedIssues(input.fields, input.tree) : []),
  ];
}
