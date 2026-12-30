import { describe, expect, it, vi } from "vitest";

import { runInBatches } from "./run-in-batches";

describe("runInBatches", () => {
  it("runs each batch together and waits before the next batch", async () => {
    const started: number[] = [];
    const finished: number[] = [];
    let releaseFirst: (() => void) | undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const run = runInBatches([1, 2, 3], 2, async (item) => {
      started.push(item);
      if (item === 1) {
        await firstGate;
      }
      finished.push(item);
    });

    await vi.waitFor(() => {
      expect(started).toEqual([1, 2]);
    });
    expect(finished).toEqual([2]);
    releaseFirst?.();
    await run;
    expect(finished).toEqual([2, 1, 3]);
  });
});
