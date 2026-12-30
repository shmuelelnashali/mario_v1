import type { IRowNode } from "ag-grid-community";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { whenRowLoaded } from "./when-row-loaded";

type Row = { mario_id: string };

function createFakeApi() {
  const nodes = new Map<string, IRowNode<Row>>();
  const listeners = new Set<() => void>();
  return {
    nodes,
    listeners,
    getRowNode: (id: string) => nodes.get(id),
    addEventListener: (_type: string, listener: () => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => {
      listeners.delete(listener);
    },
    emitModelUpdated: () => {
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
}

function node(stub: boolean): IRowNode<Row> {
  return { stub } as IRowNode<Row>;
}

describe("whenRowLoaded", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves at once when the row is already loaded", async () => {
    const api = createFakeApi();
    const loaded = node(false);
    api.nodes.set("a1", loaded);

    await expect(whenRowLoaded(api as never, "a1")).resolves.toBe(loaded);
  });

  it("waits past a loading stub for the loaded row", async () => {
    const api = createFakeApi();
    api.nodes.set("a1", node(true));
    const pending = whenRowLoaded(api as never, "a1");
    const loaded = node(false);
    api.nodes.set("a1", loaded);

    api.emitModelUpdated();

    await expect(pending).resolves.toBe(loaded);
    expect(api.listeners.size).toBe(0);
  });

  it("gives up with null after the timeout", async () => {
    const api = createFakeApi();
    const pending = whenRowLoaded(api as never, "a1", 500);

    vi.advanceTimersByTime(500);

    await expect(pending).resolves.toBeNull();
    expect(api.listeners.size).toBe(0);
  });
});
