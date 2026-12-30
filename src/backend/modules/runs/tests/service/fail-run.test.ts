import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../repository/index", () => ({
  updateRun: vi.fn(),
  findRunById: vi.fn(),
  findRunByIdempotency: vi.fn(),
  insertRun: vi.fn(),
  findLatestRunBySubject: vi.fn(),
  deleteRunsByDataset: vi.fn(),
}));

vi.mock("@/core/db/uow", () => ({
  withManageUow: vi.fn(),
}));

vi.mock("@/modules/identity/public", () => ({
  assertCanForRequest: vi.fn(),
  requireUserFromRequest: vi.fn(),
}));

vi.mock("@/core/ids", () => ({
  createSystemId: vi.fn(),
}));

vi.mock("@/core/http/sse", () => ({
  createSseResponse: vi.fn(),
  encodeSseEvent: vi.fn(),
}));

import * as repo from "../../repository/index";
import { failRun } from "../../service/index";

const updateRun = vi.mocked(repo.updateRun);

describe("failRun", () => {
  beforeEach(() => {
    updateRun.mockReset();
    updateRun.mockResolvedValue(null);
  });

  it("keeps the current stage when a run fails", async () => {
    await failRun("RUN-1", "boom");

    expect(updateRun).toHaveBeenCalledOnce();
    const patch = updateRun.mock.calls[0]?.[1];
    expect(patch).toMatchObject({
      status: "failed",
      errorMessage: "boom",
    });
    expect(patch).not.toHaveProperty("stage");
  });
});
