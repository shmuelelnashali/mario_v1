import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetManageDb, mockGetWorkDb } = vi.hoisted(() => ({
  mockGetManageDb: vi.fn(),
  mockGetWorkDb: vi.fn(),
}));

vi.mock("./manage", () => ({
  getManageDb: mockGetManageDb,
}));

vi.mock("./work", () => ({
  getWorkDb: mockGetWorkDb,
}));

import { assertReady, assertStoresReady, StoreNotReadyError } from "./guards";

function createReadyDb() {
  return {
    execute: vi.fn().mockResolvedValue({ rows: [{ "?column?": 1 }] }),
  };
}

describe("assertReady", () => {
  it("throws when not ready", () => {
    expect(() => assertReady(false, "down")).toThrow("down");
  });

  it("passes when ready", () => {
    expect(() => assertReady(true, "down")).not.toThrow();
  });
});

describe("StoreNotReadyError", () => {
  it("includes store name in the message", () => {
    const error = new StoreNotReadyError("manage", "connection refused");
    expect(error.store).toBe("manage");
    expect(error.message).toContain("manage");
    expect(error.message).toContain("connection refused");
  });
});

describe("assertStoresReady", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("resolves when both stores respond to SELECT 1", async () => {
    mockGetManageDb.mockReturnValue(createReadyDb());
    mockGetWorkDb.mockReturnValue(createReadyDb());
    await expect(assertStoresReady()).resolves.toBeUndefined();
  });

  it("throws StoreNotReadyError when manage execute fails", async () => {
    mockGetManageDb.mockReturnValue({
      execute: vi.fn().mockRejectedValue(new Error("ECONNREFUSED")),
    });
    mockGetWorkDb.mockReturnValue(createReadyDb());

    await expect(assertStoresReady()).rejects.toBeInstanceOf(
      StoreNotReadyError,
    );
    await expect(assertStoresReady()).rejects.toThrow(/manage/);
  });

  it("throws when execute times out", async () => {
    mockGetManageDb.mockReturnValue({
      execute: vi.fn().mockImplementation(
        () =>
          new Promise(() => {
            // never resolves
          }),
      ),
    });
    mockGetWorkDb.mockReturnValue(createReadyDb());

    await expect(assertStoresReady(20)).rejects.toThrow(/timed out/);
  });
});
