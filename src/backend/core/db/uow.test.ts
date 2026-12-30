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

import { withManageUow, withWorkUow } from "./uow";

describe("UoW", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("withManageUow runs the callback inside a transaction", async () => {
    const tx = { kind: "manage-tx" };
    mockGetManageDb.mockReturnValue({
      transaction: vi.fn((fn: (value: unknown) => Promise<string>) => fn(tx)),
    });

    await expect(
      withManageUow((client) => {
        expect(client).toBe(tx);
        return Promise.resolve("ok");
      }),
    ).resolves.toBe("ok");
  });

  it("withWorkUow propagates transaction failures", async () => {
    mockGetWorkDb.mockReturnValue({
      transaction: vi.fn(() => Promise.reject(new Error("boom"))),
    });

    await expect(withWorkUow(() => Promise.resolve("ok"))).rejects.toThrow(
      "boom",
    );
  });
});
