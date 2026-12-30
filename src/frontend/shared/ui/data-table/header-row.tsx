import type { Header } from "@tanstack/react-table";
import type { VirtualItem } from "@tanstack/react-virtual";

import { DataTableColumnHeader, type SortDirection } from "./column-header";
import type { ColumnPlacement, DataTableColumn } from "./types";

function ariaSortOf(
  canSort: boolean,
  sorted: SortDirection,
): "ascending" | "descending" | "none" | undefined {
  if (!canSort) {
    return undefined;
  }
  if (sorted === "asc") {
    return "ascending";
  }
  return sorted === "desc" ? "descending" : "none";
}

type DataTableHeaderRowProps<TRow> = {
  headers: Header<TRow, unknown>[];
  columns: readonly DataTableColumn<TRow>[];
  virtualColumns: VirtualItem[];
  place: ColumnPlacement;
};

export function DataTableHeaderRow<TRow>({
  headers,
  columns,
  virtualColumns,
  place,
}: DataTableHeaderRowProps<TRow>) {
  return (
    <div aria-rowindex={1} className="relative h-full" role="row">
      {virtualColumns.map((virtualColumn) => {
        const header = headers[virtualColumn.index];
        if (!header) {
          return null;
        }
        const canSort = header.column.getCanSort();
        const sorted = header.column.getIsSorted();
        return (
          <div
            aria-colindex={virtualColumn.index + 1}
            aria-sort={ariaSortOf(canSort, sorted)}
            className="absolute top-0 flex h-full items-center px-2 text-xs font-medium"
            key={header.id}
            role="columnheader"
            style={place(virtualColumn.start, virtualColumn.size)}
          >
            <DataTableColumnHeader
              label={columns[virtualColumn.index]?.header ?? header.id}
              onToggleSort={header.column.getToggleSortingHandler()}
              sorted={canSort ? sorted : undefined}
            />
          </div>
        );
      })}
    </div>
  );
}
