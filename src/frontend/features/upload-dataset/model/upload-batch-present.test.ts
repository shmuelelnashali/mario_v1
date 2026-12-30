import { describe, expect, it } from "vitest";

import { createUploadBatchItems } from "./upload-batch";
import {
  liveRowsPatch,
  presentUploadBatch,
  supportedPending,
} from "./upload-batch-present";

describe("presentUploadBatch", () => {
  it("allows upload when a supported file is pending", () => {
    const files = createUploadBatchItems([
      new File(["a"], "cities.csv", { type: "text/csv" }),
    ]);
    expect(supportedPending(files)).toHaveLength(1);
    expect(
      presentUploadBatch({
        runId: null,
        runStatus: "queued",
        runError: null,
        uploadPhase: "idle",
        uploadErrorKind: null,
        error: null,
        files,
        catalogId: "",
        isBusy: false,
      }).canSubmit,
    ).toBe(false);
    expect(
      presentUploadBatch({
        runId: null,
        runStatus: "queued",
        runError: null,
        uploadPhase: "idle",
        uploadErrorKind: null,
        error: null,
        files,
        catalogId: "CAT-1",
        isBusy: false,
      }).canSubmit,
    ).toBe(true);
  });

  it("records a new live row count for the active layer", () => {
    expect(liveRowsPatch("roads", 6, { roads: 4 })).toEqual({ roads: 6 });
    expect(liveRowsPatch("roads", 4, { roads: 4 })).toBeNull();
  });
});
