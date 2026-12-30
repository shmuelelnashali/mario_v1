"use client";

import { usePathname, useSearchParams } from "next/navigation";

import type { CatalogView } from "@/entities/standard";

const VIEW_PARAM = "view";

/** The selected query lives in the URL, so a refresh keeps it. */
export function useSelectedView(views: readonly CatalogView[]) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get(VIEW_PARAM);
  const selected =
    views.find((view) => view.id === selectedId) ?? views[0] ?? null;

  function writeSelection(id: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (id === null) {
      params.delete(VIEW_PARAM);
    } else {
      params.set(VIEW_PARAM, id);
    }
    const query = params.toString();
    // The list is already loaded, so a router navigation would only refetch
    // the page's initial data from the server.
    window.history.replaceState(
      null,
      "",
      query === "" ? pathname : `${pathname}?${query}`,
    );
  }

  return {
    selected,
    selectView: (id: string) => writeSelection(id),
    // Clearing the URL falls back to the first query in the list.
    clearSelection: () => writeSelection(null),
  };
}
