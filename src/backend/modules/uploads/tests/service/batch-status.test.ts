import { describe, expect, it } from "vitest";

import { uploadBatchStatus } from "../../service/batch-status";

describe("uploadBatchStatus", () => {
  it("is completed when every file completed", () => {
    expect(uploadBatchStatus(["completed", "completed"])).toBe("completed");
  });

  it("is failed when every file finished and at least one failed", () => {
    expect(uploadBatchStatus(["completed", "failed"])).toBe("failed");
  });

  it("is in progress while any file is still running", () => {
    expect(uploadBatchStatus(["completed", "importing"])).toBe("in_progress");
  });
});
