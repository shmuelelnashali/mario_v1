/**
 * Validation on the enrichment grid: a cell whose checks failed is painted
 * (light red error, light orange warning); `cellTooltip` gives its messages
 * for the grid's one tooltip (ui/cell-tooltip).
 * The `validation_status` column stays hidden: the quick filter filters on it.
 * Docs (Hebrew): docs/validation.md
 */
import type { ColDef } from "ag-grid-community";

import {
  cellIssues,
  issueMessage,
  VALIDATION_STATUS_COLUMN,
  worstSeverity,
} from "@/entities/dataset";
import type { DatasetRow, ValidationIssue } from "@/entities/dataset";

export const CELL_ERROR_CLASS = "mario-cell-error";
export const CELL_WARNING_CLASS = "mario-cell-warning";

/** One line per failed check; fields are named as the grid headers name them. */
function issuesTooltip(issues: readonly ValidationIssue[]): string | undefined {
  if (issues.length === 0) return undefined;
  return issues.map((issue) => issueMessage(issue, issue.field)).join("\n");
}

function severityRules(
  issuesOf: (data: DatasetRow | undefined) => ValidationIssue[],
): ColDef<DatasetRow>["cellClassRules"] {
  return {
    [CELL_ERROR_CLASS]: ({ data }) => worstSeverity(issuesOf(data)) === "error",
    [CELL_WARNING_CLASS]: ({ data }) =>
      worstSeverity(issuesOf(data)) === "warning",
  };
}

/** Never shown, nor offered in the column chooser; its filter still applies. */
function hiddenStatusColumn(def: ColDef<DatasetRow>): ColDef<DatasetRow> {
  return {
    ...def,
    hide: true,
    lockVisible: true,
    suppressColumnsToolPanel: true,
  };
}

function markedColumn(
  def: ColDef<DatasetRow>,
  field: string,
): ColDef<DatasetRow> {
  const issuesOf = (data: DatasetRow | undefined) => cellIssues(data, field);
  return {
    ...def,
    cellClassRules: { ...def.cellClassRules, ...severityRules(issuesOf) },
  };
}

/** A cell's messages, one per line; undefined when the cell has none. */
export function cellTooltip(
  data: DatasetRow | undefined,
  field: string | undefined,
): string | undefined {
  return field ? issuesTooltip(cellIssues(data, field)) : undefined;
}

/** Paint failed cells, and hide the status column. */
export function withValidationMarks(
  defs: readonly ColDef<DatasetRow>[],
): ColDef<DatasetRow>[] {
  return defs.map((def) => {
    if (def.field === VALIDATION_STATUS_COLUMN) return hiddenStatusColumn(def);
    return def.field ? markedColumn(def, def.field) : def;
  });
}
