import type { ReactNode } from "react";

export type DataTableColumn<TRow> = {
  id: string;
  header: string;
  /** Plain value used for sorting, searching and as the default cell text. */
  value: (row: TRow) => string | number;
  /** Custom cell content; defaults to the plain value. */
  cell?: (row: TRow) => ReactNode;
  /** Minimum width in px. Columns grow to fill the table when it is wider. */
  size?: number;
  /** Defaults to `true`. */
  sortable?: boolean;
};

/** Absolute placement of a column inside the table's inner width. */
export type ColumnPlacement = (
  start: number,
  size: number,
) => { insetInlineStart: string; width: string };
