/**
 * A row assigned to a target table has no use for the fields other tables
 * have and its table lacks: those cells are greyed (and, in cell-editing,
 * not edited). A row not yet assigned may still go to any table, so all of
 * its cells stay as they are.
 */
import type { ColDef } from "ag-grid-community";

import { isOutsideRowTable } from "@/entities/dataset";
import type { DatasetGridColumn, DatasetRow } from "@/entities/dataset";

export const CELL_NOT_IN_TABLE_CLASS = "mario-cell-not-in-table";

/** Grey the cells of fields the row's target table does not have. */
export function withTableFieldMarks(
  defs: readonly ColDef<DatasetRow>[],
  columns: readonly DatasetGridColumn[],
): ColDef<DatasetRow>[] {
  const byId = new Map(columns.map((column) => [column.id, column]));
  return defs.map((def) => {
    const column = def.field ? byId.get(def.field) : undefined;
    if (!column?.edit?.table_ids) return def;
    return {
      ...def,
      cellClassRules: {
        ...def.cellClassRules,
        [CELL_NOT_IN_TABLE_CLASS]: ({ data }) =>
          isOutsideRowTable(data, column),
      },
    };
  });
}
