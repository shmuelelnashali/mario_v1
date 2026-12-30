import type { RowsFilterModel } from "@/entities/dataset";

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, nested]) => [key, canonical(nested)]),
    );
  }
  return value;
}

/**
 * One string per filter, whatever order its columns were merged in: each
 * grid combines "peer, then own", so the same filter reaches the two grids
 * (and the map's reveal) with its keys in different orders.
 */
export function filterKey(model: RowsFilterModel): string {
  return JSON.stringify(canonical(model));
}
