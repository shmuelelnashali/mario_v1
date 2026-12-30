"use client";

import {
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useMemo, useRef, useState } from "react";

import { DataTableHeaderRow } from "./header-row";
import { DataTableRow } from "./row";
import { DataTableToolbar } from "./toolbar";
import type { DataTableColumn } from "./types";
import { useRightScrollbar } from "./use-right-scrollbar";
import { cn } from "@/shared/lib/utils";
import { useDirection } from "@/shared/ui/direction";

export type { DataTableColumn } from "./types";

/**
 * Top margin that lines an adjacent element up with the table itself (below
 * the search toolbar: `h-8` + the `gap-3` of the table wrapper = 2.75rem).
 */
export const DATA_TABLE_BODY_OFFSET_CLASS = "xl:mt-11";

const DEFAULT_COLUMN_SIZE = 160;
const DEFAULT_ROW_HEIGHT = 48;
const HEADER_HEIGHT = 44;
const ROW_OVERSCAN = 8;
const COLUMN_OVERSCAN = 3;

type DataTableProps<TRow> = {
  /** Accessible name of the table. */
  label: string;
  /** Keep this array reference stable (module constant) between renders. */
  columns: readonly DataTableColumn<TRow>[];
  data: TRow[];
  getRowId: (row: TRow) => string;
  /** Enables the search box (the text doubles as its accessible name). */
  searchLabel?: string;
  emptyMessage: string;
  /** Makes rows interactive: click, Enter or Space on a row opens it (e.g. a details card). */
  onRowActivate?: (row: TRow) => void;
  /** Id (from `getRowId`) of the row currently opened by `onRowActivate`. */
  selectedRowId?: string | null;
  rowHeight?: number;
  /** Take the height of the (flex column) parent instead of growing up to 70% of the screen. */
  fill?: boolean;
  className?: string;
};

/**
 * The only table in the app: TanStack Table for sorting / filtering and
 * TanStack Virtual for row and column windowing. Layout is absolute-positioned
 * so only the visible window is in the DOM.
 */
export function DataTable<TRow>({
  label,
  columns,
  data,
  getRowId,
  searchLabel,
  emptyMessage,
  onRowActivate,
  selectedRowId,
  rowHeight = DEFAULT_ROW_HEIGHT,
  fill = false,
  className,
}: DataTableProps<TRow>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [search, setSearch] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const isRtl = useDirection() === "rtl";

  // TanStack Table needs referentially stable column definitions between renders.
  const tableColumns = useMemo(
    () =>
      columns.map((column): ColumnDef<TRow> => ({
        id: column.id,
        accessorFn: column.value,
        header: column.header,
        enableSorting: column.sortable ?? true,
      })),
    [columns],
  );

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table is required for DataTable sorting and filtering; scoped to this line only
  const table = useReactTable({
    data,
    columns: tableColumns,
    getRowId,
    state: { sorting, globalFilter: search },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });
  const rows = table.getRowModel().rows;
  const headers = table.getHeaderGroups()[0]?.headers ?? [];

  const sizes = columns.map((column) => column.size ?? DEFAULT_COLUMN_SIZE);
  const totalSize = sizes.reduce((sum, size) => sum + size, 0);

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: ROW_OVERSCAN,
  });
  const columnVirtualizer = useVirtualizer({
    horizontal: true,
    isRtl,
    count: columns.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => sizes[index] ?? DEFAULT_COLUMN_SIZE,
    overscan: COLUMN_OVERSCAN,
  });
  const virtualColumns = columnVirtualizer.getVirtualItems();

  // Columns are laid out in % of the inner width, which is at least `totalSize`
  // px and at least the viewport: at minimum width it equals the px sizes,
  // wider it stretches proportionally.
  const innerStyle = { width: totalSize, minWidth: "100%" };
  const scrollbarDirections = useRightScrollbar(scrollRef, totalSize);
  const place = (start: number, size: number) => ({
    insetInlineStart: `${(start / totalSize) * 100}%`,
    width: `${(size / totalSize) * 100}%`,
  });

  return (
    <div
      className={cn("flex flex-col gap-3", fill && "min-h-0 flex-1", className)}
    >
      {searchLabel ? (
        <DataTableToolbar
          onSearchChange={setSearch}
          search={search}
          searchLabel={searchLabel}
          shownCount={rows.length}
          totalCount={data.length}
        />
      ) : null}
      <div
        aria-colcount={columns.length}
        aria-label={label}
        aria-rowcount={rows.length + 1}
        className={cn(
          "data-table-scroll relative overflow-auto",
          fill ? "min-h-0 flex-1" : "max-h-[70vh]",
        )}
        dir={scrollbarDirections.viewport}
        ref={scrollRef}
        role="table"
      >
        <div
          className="bg-muted/60 text-muted-foreground sticky top-0 z-10 border-b backdrop-blur-sm"
          dir={scrollbarDirections.content}
          role="rowgroup"
          style={{ ...innerStyle, height: HEADER_HEIGHT }}
        >
          <DataTableHeaderRow
            columns={columns}
            headers={headers}
            place={place}
            virtualColumns={virtualColumns}
          />
        </div>
        <div
          className="relative"
          dir={scrollbarDirections.content}
          role="rowgroup"
          style={{
            ...innerStyle,
            height: rows.length === 0 ? "auto" : rowVirtualizer.getTotalSize(),
          }}
        >
          {rows.length === 0 ? (
            <div role="row">
              <div
                aria-colspan={columns.length}
                className="text-muted-foreground p-8 text-center text-sm"
                role="cell"
              >
                {emptyMessage}
              </div>
            </div>
          ) : (
            rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const row = rows[virtualRow.index];
              return row ? (
                <DataTableRow
                  columns={columns}
                  isSelected={row.id === selectedRowId}
                  key={row.id}
                  onActivate={onRowActivate}
                  place={place}
                  row={row}
                  virtualColumns={virtualColumns}
                  virtualRow={virtualRow}
                />
              ) : null;
            })
          )}
        </div>
      </div>
    </div>
  );
}
