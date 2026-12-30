import { describe, expect, it, vi } from "vitest";

import { createSelectionStore } from "./selection-store";

describe("createSelectionStore", () => {
  it("starts empty and idle", () => {
    const view = createSelectionStore().getSnapshot();

    expect(view).toMatchObject({
      summary: null,
      counting: false,
      headerState: "none",
      error: null,
    });
    expect(() => {
      view.actions.toggleAll();
    }).not.toThrow();
  });

  it("publishes a new view to subscribers until they leave", () => {
    const store = createSelectionStore();
    const listener = vi.fn();
    const leave = store.subscribe(listener);
    const next = { ...store.getSnapshot(), error: "x" };

    store.set(next);
    leave();
    store.set({ ...next, error: null });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().error).toBeNull();
  });
});
