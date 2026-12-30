import type { ColDef, ValueFormatterParams } from "ag-grid-community";

/**
 * Show each stored id by its name (the target table column: "מבנים", not
 * "CTB-…"); an id with no name shows as it is. The column's filter is turned
 * off: it would match the stored ids, not the names on screen.
 */
export function withValueLabels<TData>(
  def: ColDef<TData>,
  labels: Readonly<Record<string, string>> | null | undefined,
): ColDef<TData> {
  if (!labels) {
    return def;
  }
  return {
    ...def,
    filter: false,
    valueFormatter: ({ value }: ValueFormatterParams<TData>) => {
      if (typeof value !== "string") {
        return "";
      }
      return labels[value] ?? value;
    },
  };
}
