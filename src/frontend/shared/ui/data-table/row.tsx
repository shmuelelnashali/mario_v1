import type { Row } from "@tanstack/react-table";
import type { VirtualItem } from "@tanstack/react-virtual";

import type { ColumnPlacement, DataTableColumn } from "./types";
import { cn } from "@/shared/lib/utils";

type DataTableRowProps<TRow> = {
  row: Row<TRow>;
  /** Position of the row in the sorted / filtered result (0-based). */
  virtualRow: VirtualItem;
  columns: readonly DataTableColumn<TRow>[];
  virtualColumns: VirtualItem[];
  place: ColumnPlacement;
  isSelected: boolean;
  onActivate?: ((row: TRow) => void) | undefined;
};

function CellContent<TRow>({
  column,
  row,
}: {
  column: DataTableColumn<TRow>;
  row: TRow;
}) {
  if (column.cell) {
    return column.cell(row);
  }
  const text = String(column.value(row));
  return (
    <span className="line-clamp-2 leading-snug" title={text}>
      {text}
    </span>
  );
}

/**
 * With `onActivate`, the first cell holds a real `<button>` (the tab stop and
 * the accessible name for keyboard / assistive tech). Its click, like a click
 * anywhere on the row, is handled once by the row, so the whole row is a
 * pointer target without a second control.
 */
export function DataTableRow<TRow>({
  row,
  virtualRow,
  columns,
  virtualColumns,
  place,
  isSelected,
  onActivate,
}: DataTableRowProps<TRow>) {
  return (
    <div
      aria-rowindex={virtualRow.index + 2}
      aria-selected={onActivate ? isSelected : undefined}
      className={cn(
        "hover:bg-muted/40 absolute start-0 top-0 w-full border-b transition-colors last:border-b-0",
        onActivate && "cursor-pointer",
        isSelected && "bg-muted",
      )}
      onClick={onActivate ? () => onActivate(row.original) : undefined}
      role="row"
      style={{
        height: virtualRow.size,
        transform: `translateY(${virtualRow.start}px)`,
      }}
    >
      {virtualColumns.map((virtualColumn) => {
        const column = columns[virtualColumn.index];
        if (!column) {
          return null;
        }
        const content = <CellContent column={column} row={row.original} />;
        return (
          <div
            aria-colindex={virtualColumn.index + 1}
            className="absolute top-0 flex h-full min-w-0 items-center px-2 text-sm"
            key={column.id}
            role="cell"
            style={place(virtualColumn.start, virtualColumn.size)}
          >
            {onActivate && virtualColumn.index === 0 ? (
              <button
                className="focus-visible:ring-ring flex min-w-0 items-center rounded-sm text-start outline-hidden focus-visible:ring-2"
                type="button"
              >
                {content}
              </button>
            ) : (
              content
            )}
          </div>
        );
      })}
    </div>
  );
}
