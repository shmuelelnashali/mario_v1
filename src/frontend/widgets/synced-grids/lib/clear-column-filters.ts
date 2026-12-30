import type { GridApi } from "ag-grid-community";

/**
 * Drop column filters from the grids that hold them (a shared column, like
 * mario_id, sits in both), or every filter with "all". A grid that held none
 * still reloads: its datasource sends the peer's filter along with its own.
 */
export async function clearColumnFilters<TData>(
  apis: GridApi<TData>[],
  keys: string[] | "all",
): Promise<void> {
  const touched = new Set<GridApi<TData>>();
  for (const api of apis) {
    const model = api.getFilterModel();
    const owned =
      keys === "all" ? Object.keys(model) : keys.filter((key) => key in model);
    for (const key of owned) {
      await api.setColumnFilterModel(key, null);
    }
    if (owned.length > 0) {
      touched.add(api);
    }
  }
  if (touched.size === 0) {
    return;
  }
  // Every model is cleared before any grid reloads, so neither reads its
  // peer's filter half-removed. Source "api": no peer sync echoes back.
  for (const api of apis) {
    if (touched.has(api)) {
      api.onFilterChanged("api");
    } else {
      api.refreshServerSide({ purge: true });
    }
  }
}
