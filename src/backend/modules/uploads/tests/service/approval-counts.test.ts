import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/core/physical", () => ({
  resolveStagingPair: vi.fn(),
  countWorkApproval: vi.fn(),
}));

import { countWorkApproval, resolveStagingPair } from "@/core/physical";

import { approvalCountsForDatasets } from "../../service/approval-counts";

const resolvePair = vi.mocked(resolveStagingPair);
const countApproval = vi.mocked(countWorkApproval);

describe("approvalCountsForDatasets", () => {
  beforeEach(() => {
    resolvePair.mockReset();
    countApproval.mockReset();
  });

  it("returns empty counts when no work table exists", async () => {
    resolvePair.mockResolvedValue(null);

    await expect(approvalCountsForDatasets(["DST-1"])).resolves.toEqual({
      approved_count: null,
      in_progress_count: null,
    });
    expect(countApproval).not.toHaveBeenCalled();
  });

  it("sums approved and in-progress rows across work tables", async () => {
    resolvePair
      .mockResolvedValueOnce({
        rawTable: "stg_raw_a",
        enrichmentTable: "stg_enr_a",
      })
      .mockResolvedValueOnce({
        rawTable: "stg_raw_b",
        enrichmentTable: "stg_enr_b",
      });
    countApproval
      .mockResolvedValueOnce({ approved: 2, inProgress: 3 })
      .mockResolvedValueOnce({ approved: 1, inProgress: 4 });

    await expect(
      approvalCountsForDatasets(["DST-1", "DST-2"]),
    ).resolves.toEqual({
      approved_count: 3,
      in_progress_count: 7,
    });
  });
});
