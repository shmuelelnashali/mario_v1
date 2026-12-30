import type { SelectionSummary } from "@/entities/dataset";

import type { HeaderState } from "./header-state";

export type SelectionActions = {
  /** Header box: add the filter's rows, or take them out when it is full. */
  toggleAll(): void;
  toggleRow(rowId: string, selected: boolean): void;
  clear(): void;
};

export type SelectionView = {
  /** Null until the first count lands. */
  summary: SelectionSummary | null;
  /** The summary on show belongs to the previous filter: a recount runs. */
  counting: boolean;
  headerState: HeaderState;
  /**
   * Presses are still being saved. Locks nothing (the boxes stay usable);
   * for what reads the count, which settles once they land.
   */
  saving: boolean;
  error: string | null;
  actions: SelectionActions;
};

/**
 * The channel to the header and cell renderers. AG Grid mounts those itself
 * and copies the params it hands them, so a value passed in would freeze at
 * column-creation time (the POC lost a week to exactly that). A store is
 * functions, and a copy keeps their references — so the renderers subscribe
 * and always read the current view.
 */
// Function properties, not methods: subscribe and getSnapshot are handed to
// useSyncExternalStore detached from the store, and they use no `this`.
export type SelectionStore = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => SelectionView;
  set: (view: SelectionView) => void;
};

const idle: SelectionActions = {
  toggleAll() {},
  toggleRow() {},
  clear() {},
};

export function createSelectionStore(): SelectionStore {
  let view: SelectionView = {
    summary: null,
    counting: false,
    headerState: "none",
    saving: false,
    error: null,
    actions: idle,
  };
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => view,
    set: (next) => {
      view = next;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}
