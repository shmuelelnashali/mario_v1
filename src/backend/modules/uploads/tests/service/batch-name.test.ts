import { describe, expect, it } from "vitest";

import { uploadBatchName } from "../../service/batch-name";

describe("uploadBatchName", () => {
  it("uses the file name when the batch has one file", () => {
    expect(uploadBatchName("roads.csv", 1)).toBe("roads.csv");
  });

  it("adds the file count when the batch has several files", () => {
    expect(uploadBatchName("roads.csv", 3)).toBe("roads.csv (3)");
  });
});
