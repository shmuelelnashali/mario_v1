import type { ColDef } from "ag-grid-community";

import type { DatasetGridColumn, DatasetRow } from "@/entities/dataset";
import type { ColumnMapping } from "@/shared/api/generated";

import { FillColumnHeader } from "../ui/fill-column-header";
import type { FillColumnHeaderParams } from "../ui/fill-column-header";
import { ownMappings } from "./mapping-form";

/**
 * Give each enrichment column the catalog maps from a raw column a header that
 * opens the fill dialog on click, marked when the column has a recorded
 * mapping. Other columns keep the plain header (management decides which
 * columns are mapped).
 */
export function withFillHeader(
  defs: ColDef<DatasetRow>[],
  input: {
    columns: readonly DatasetGridColumn[];
    /** The Dataset's recorded mappings (none while they load). */
    mappings: readonly ColumnMapping[];
    onFill: (column: DatasetGridColumn) => void;
  },
): ColDef<DatasetRow>[] {
  const fillable = new Map(
    input.columns
      .filter((column) => column.edit?.fill_mode === "raw_column")
      .map((column) => [column.id, column]),
  );
  return defs.map((def) => {
    const column = def.field ? fillable.get(def.field) : undefined;
    if (!column) {
      return def;
    }
    const params: FillColumnHeaderParams = {
      isMapped:
        ownMappings({
          mappings: input.mappings,
          fieldKey: column.id,
          tables: column.edit?.raw_tables ?? [],
        }).length > 0,
      onOpen: () => {
        input.onFill(column);
      },
    };
    return {
      ...def,
      headerClass: "cursor-pointer",
      headerComponentParams: {
        innerHeaderComponent: FillColumnHeader,
        innerHeaderComponentParams: params,
      },
    };
  });
}
