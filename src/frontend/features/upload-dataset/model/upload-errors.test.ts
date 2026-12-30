import { describe, expect, it } from "vitest";

import { copy } from "@/shared/copy";

import {
  importFailureMessage,
  isInFlightImport,
  isUploadAbortError,
  submitFailureMessage,
} from "./upload-errors";

describe("upload error helpers", () => {
  it("detects an abort and an in-flight import", () => {
    expect(
      isUploadAbortError(
        new DOMException("The operation was aborted.", "AbortError"),
      ),
    ).toBe(true);
    expect(isUploadAbortError(new Error("no"))).toBe(false);
    expect(isInFlightImport("importing")).toBe(true);
    expect(isInFlightImport("inspected")).toBe(false);
  });

  it("maps inspect and import failures to copy", () => {
    expect(submitFailureMessage("x", null)).toBe(copy.upload.uploadFailed);
    expect(submitFailureMessage("x", "UPL-1")).toBe(copy.upload.inspectFailed);
    expect(importFailureMessage(null)).toBe(copy.upload.failed);
  });
});
