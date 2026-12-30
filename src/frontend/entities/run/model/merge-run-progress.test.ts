import { describe, expect, it } from "vitest";

import { mergeRunProgress } from "./merge-run-progress";

describe("mergeRunProgress", () => {
  it("prefers SSE state over poll data", () => {
    expect(
      mergeRunProgress(
        {
          status: "running",
          progress: 55,
          stage: "importing",
          errorMessage: null,
          importedRows: 3,
          measuredLoaded: 2,
          measuredTotal: 4,
          measuredUnit: "rows",
        },
        {
          status: "queued",
          progress: 0,
          stage: null,
          error_message: null,
          started_at: "2026-01-01T00:00:00.000Z",
        },
        false,
      ),
    ).toEqual({
      status: "running",
      progress: 55,
      stage: "importing",
      errorMessage: null,
      importedRows: 3,
      measuredLoaded: 2,
      measuredTotal: 4,
      measuredUnit: "rows",
      startedAt: "2026-01-01T00:00:00.000Z",
      isLoading: false,
    });
  });

  it("falls back to poll data and defaults", () => {
    expect(mergeRunProgress(null, null, true)).toEqual({
      status: "queued",
      progress: 0,
      stage: null,
      errorMessage: null,
      importedRows: null,
      measuredLoaded: null,
      measuredTotal: null,
      measuredUnit: null,
      startedAt: null,
      isLoading: true,
    });
    expect(
      mergeRunProgress(
        null,
        {
          status: "failed",
          progress: 10,
          stage: "copy",
          error_message: "boom",
        },
        false,
      ),
    ).toEqual({
      status: "failed",
      progress: 10,
      stage: "copy",
      errorMessage: "boom",
      importedRows: null,
      measuredLoaded: null,
      measuredTotal: null,
      measuredUnit: null,
      startedAt: null,
      isLoading: false,
    });
  });
});
