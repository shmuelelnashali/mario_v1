import { describe, expect, it, vi } from "vitest";

import { insertRawFromLoadInBatches } from "./staging";

describe("insertRawFromLoadInBatches", () => {
  it("reports cumulative loaded after each convert batch", async () => {
    const loaded: number[] = [];
    const runBatch = vi
      .fn()
      .mockResolvedValueOnce({
        count: 5000,
        lastId: "11111111-1111-1111-1111-111111111111",
      })
      .mockResolvedValueOnce({
        count: 5000,
        lastId: "22222222-2222-2222-2222-222222222222",
      })
      .mockResolvedValueOnce({
        count: 120,
        lastId: "33333333-3333-3333-3333-333333333333",
      });

    await insertRawFromLoadInBatches({
      executeBatch: runBatch,
      batchSize: 5000,
      onLoaded: (count) => {
        loaded.push(count);
      },
    });

    expect(loaded).toEqual([5000, 10000, 10120]);
    expect(runBatch).toHaveBeenCalledTimes(3);
    expect(runBatch).toHaveBeenNthCalledWith(1, null);
    expect(runBatch).toHaveBeenNthCalledWith(
      2,
      "11111111-1111-1111-1111-111111111111",
    );
    expect(runBatch).toHaveBeenNthCalledWith(
      3,
      "22222222-2222-2222-2222-222222222222",
    );
  });

  it("stops when a batch returns no rows", async () => {
    const loaded: number[] = [];
    await insertRawFromLoadInBatches({
      executeBatch: () => Promise.resolve({ count: 0, lastId: null }),
      batchSize: 5000,
      onLoaded: (count) => {
        loaded.push(count);
      },
    });
    expect(loaded).toEqual([]);
  });
});
