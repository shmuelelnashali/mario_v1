"use client";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import {
  addSelectionRound,
  clearSelection,
  fetchSelectionSummary,
  toggleSelectionRow,
} from "@/entities/dataset";
import type { ViewFilter } from "@/entities/dataset";
import { copy } from "@/shared/copy";

import { headerStateOf } from "./header-state";
import type { HeaderState } from "./header-state";
import { selectionQueryKey } from "./selection-query-key";
import { createSelectionStore } from "./selection-store";
import type { SelectionActions, SelectionStore } from "./selection-store";

type UseDatasetSelectionOptions = {
  datasetId: string;
  /** The filter on screen (columns + drawn area), read when it is needed. */
  getFilter: () => ViewFilter;
  /** A write failed: rows already on screen may carry a wrong `mario_selected`. */
  onSelectionChanged: () => void;
  /**
   * One row's box was pressed: show its new state on the rows on screen now,
   * before the server answers (and back again if the write fails).
   */
  onRowToggled: (rowId: string, selected: boolean) => void;
  /**
   * The header box or "clear" was pressed: show the new state on every row on
   * screen now. The grids hold only rows the filter on screen matches, so
   * after "all" (or "none") of them that is exactly what the server will say.
   */
  onLoadedRowsToggled: (selected: boolean) => void;
};

/**
 * The viewer's row selection on a Dataset. It lives on the SERVER as a log
 * of rounds; this hook writes rounds and reads the counts back.
 *
 * "Select all" sends the filter on screen as the round itself — read from the
 * grids and the map at click time, never captured earlier: a filter remembered from a
 * render ago is precisely how "select 4, clear the filter, all 2M are
 * selected" happened in the POC.
 *
 * Every press shows at once (the rows on screen, the header box) and is
 * written in the background, in one queue, so presses land in the order they
 * were made and nothing has to be locked meanwhile. The counts (and the map)
 * are read back once the queue drains; a failed write reloads the rows.
 */
export function useDatasetSelection({
  datasetId,
  getFilter,
  onSelectionChanged,
  onRowToggled,
  onLoadedRowsToggled,
}: UseDatasetSelectionOptions): {
  store: SelectionStore;
  /** Call when a grid's filter or the drawn area changes, so the header recounts. */
  filterChanged: () => void;
  /** Call when rows were written: a filter may match others than counted. */
  rowsChanged: () => void;
} {
  const [store] = useState(createSelectionStore);
  const [filter, setFilter] = useState<ViewFilter>({
    filterModel: {},
    areaId: null,
  });
  const [error, setError] = useState<string | null>(null);
  // The header box as the last press left it, until the server's count lands.
  const [shownHeader, setShownHeader] = useState<HeaderState | null>(null);
  // Presses not yet saved: what reads the count waits for them.
  const [isSaving, setIsSaving] = useState(false);
  const queryClient = useQueryClient();

  const summary = useQuery({
    // TanStack hashes the key with sorted object keys, so the same filter
    // merged in a different column order is the same query.
    queryKey: [...selectionQueryKey(datasetId), filter],
    queryFn: () => fetchSelectionSummary(datasetId, filter),
    // The box keeps its last state while a new filter is counted, instead of
    // flashing empty on every filter change.
    placeholderData: keepPreviousData,
  });

  const recount = () =>
    queryClient.invalidateQueries({
      queryKey: selectionQueryKey(datasetId),
    });

  const writes = useRef<Promise<void>>(Promise.resolve());
  const queued = useRef(0);

  /** Write in turn; `undo` puts back what was shown if the write fails. */
  const enqueue = (run: () => Promise<unknown>, undo: () => void) => {
    setError(null);
    setIsSaving(true);
    queued.current += 1;
    writes.current = writes.current
      .then(run)
      .then(
        () => undefined,
        () => {
          undo();
          setError(copy.processing.selection.updateFailed);
          onSelectionChanged();
        },
      )
      .then(async () => {
        queued.current -= 1;
        if (queued.current > 0) return;
        await recount();
        if (queued.current === 0) {
          setShownHeader(null);
          setIsSaving(false);
        }
      });
  };

  const headerState = shownHeader ?? headerStateOf(summary.data ?? null);

  const actions: SelectionActions = {
    toggleAll() {
      const isAdding = headerState !== "all";
      const filterNow = getFilter();
      onLoadedRowsToggled(isAdding);
      setShownHeader(isAdding ? "all" : "none");
      enqueue(
        () => addSelectionRound(datasetId, isAdding ? "add" : "sub", filterNow),
        () => {},
      );
    },
    toggleRow(rowId, selected) {
      onRowToggled(rowId, selected);
      enqueue(
        () => toggleSelectionRow(datasetId, selected ? "add" : "sub", rowId),
        () => {
          onRowToggled(rowId, !selected);
        },
      );
    },
    clear() {
      onLoadedRowsToggled(false);
      setShownHeader("none");
      enqueue(
        () => clearSelection(datasetId),
        () => {},
      );
    },
  };

  // Published after render, never during it: the store is read by renderers
  // AG Grid owns, and they re-render off this.
  useEffect(() => {
    store.set({
      summary: summary.data ?? null,
      counting: summary.isPlaceholderData,
      headerState,
      saving: isSaving,
      error,
      actions,
    });
  });

  return {
    store,
    filterChanged: () => {
      setFilter(getFilter());
    },
    rowsChanged: () => {
      void recount();
    },
  };
}
