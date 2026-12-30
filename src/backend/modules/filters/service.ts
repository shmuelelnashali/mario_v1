import "server-only";

import { stagingFilterTargetSql } from "@/core/physical";
import type { StagingColumnInfo, StagingSide } from "@/core/physical";
import { compileFilterModel } from "@/core/query";
import type { FilterColumns, FilterModel } from "@/core/query";

/** A Dataset's columns per side of its working view, as core/physical lists them. */
export type DatasetColumns = Readonly<
  Record<StagingSide, readonly StagingColumnInfo[]>
>;

/**
 * The id a filter uses for a column. A work column named like a source column
 * is `work:<name>`; the plain name filters the raw one. `mario_id` is shared.
 */
// nosemgrep: mario.service-must-mention-authz -- pure filter translation, no actor or data access
export function filterIdFor(
  columns: DatasetColumns,
  side: StagingSide,
  name: string,
): string {
  const isShadowed =
    side === "enrichment" &&
    name !== "mario_id" &&
    columns.raw.some((column) => column.name === name);
  return isShadowed ? `work:${name}` : name;
}

/**
 * The columns a filter may name, and the SQL each one filters. Both grids
 * filter the joined working view (enrichment ⋈ raw), so they always get the
 * same rows, in the same order, with the same total.
 */
// nosemgrep: mario.service-must-mention-authz -- pure filter translation, no actor or data access
export function filterColumnsFor(columns: DatasetColumns): FilterColumns {
  const allowed: Record<string, FilterColumns[string]> = {};
  for (const side of ["enrichment", "raw"] as const) {
    for (const column of columns[side]) {
      allowed[filterIdFor(columns, side, column.name)] = {
        column: stagingFilterTargetSql(side, column),
        kind: column.kind,
      };
    }
  }
  return allowed;
}

/**
 * The one place a grid filter becomes a condition on a Dataset's rows — the
 * table's pages, counts and locate today, the tools' scope next. Undefined
 * means no filter (every row). An unknown column is a ValidationError.
 */
// nosemgrep: mario.service-must-mention-authz -- pure filter translation, no actor or data access
export function compileDatasetFilter(
  columns: DatasetColumns,
  filterModel: FilterModel,
): ReturnType<typeof compileFilterModel> {
  return compileFilterModel(filterModel, filterColumnsFor(columns));
}
