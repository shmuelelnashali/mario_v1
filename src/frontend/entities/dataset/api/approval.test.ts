import { beforeEach, describe, expect, it, vi } from "vitest";

import { datasetsRowsApprove } from "@/shared/api/generated";

import { approveRows } from "./approval";

vi.mock("@/shared/api/client", () => ({ configureApiClient: vi.fn() }));
vi.mock("@/shared/api/generated", () => ({ datasetsRowsApprove: vi.fn() }));

const answer = (value: object) =>
  vi
    .mocked(datasetsRowsApprove)
    .mockResolvedValue(
      value as Awaited<ReturnType<typeof datasetsRowsApprove>>,
    );

describe("approveRows", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends each approval under a key of its own", async () => {
    answer({ data: { changed: 2, skipped: 1, details: { incomplete: 1 } } });

    expect(await approveRows("ds-1", ["r1", "r2", "r3"])).toEqual({
      approved: 2,
      incomplete: 1,
    });
    await approveRows("ds-1", ["r1"]);

    const keys = vi
      .mocked(datasetsRowsApprove)
      .mock.calls.map(([options]) => options.headers["Idempotency-Key"]);
    expect(new Set(keys).size).toBe(2);
  });

  it("throws when the server refuses", async () => {
    answer({ error: { status: 403 } });

    await expect(approveRows("ds-1", ["r1"])).rejects.toThrow(
      "Failed to approve the rows",
    );
  });
});
