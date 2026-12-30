import { describe, expect, it } from "vitest";

import { isTerminalRunStatus, parseRunEvent } from "./parse-run-event";

describe("parseRunEvent", () => {
  it("parses progress payloads", () => {
    expect(
      parseRunEvent(
        JSON.stringify({
          status: "running",
          progress: 40,
          stage: "importing",
        }),
      ),
    ).toEqual({
      status: "running",
      progress: 40,
      stage: "importing",
      errorMessage: null,
      importedRows: null,
      measuredLoaded: null,
      measuredTotal: null,
      measuredUnit: null,
    });
  });

  it("keeps an optional stage measurement and ignores a partial one", () => {
    expect(
      parseRunEvent(
        JSON.stringify({
          status: "running",
          progress: 40,
          stage: "copying_raw:roads",
          measured_loaded: 2,
          measured_total: 4,
          measured_unit: "rows",
        }),
      ),
    ).toMatchObject({
      measuredLoaded: 2,
      measuredTotal: 4,
      measuredUnit: "rows",
    });
    expect(
      parseRunEvent(
        JSON.stringify({
          status: "running",
          progress: 40,
          stage: "copying_raw:roads",
          measured_loaded: 2,
          measured_unit: "rows",
        }),
      ),
    ).toMatchObject({
      measuredLoaded: 2,
      measuredTotal: null,
      measuredUnit: "rows",
    });
  });

  it("keeps a measured imported row count and ignores a missing one", () => {
    expect(
      parseRunEvent(
        JSON.stringify({
          status: "running",
          progress: 40,
          stage: "indexing:roads",
          imported_rows: 8,
        }),
      )?.importedRows,
    ).toBe(8);
    expect(
      parseRunEvent(
        JSON.stringify({
          status: "running",
          progress: 40,
          stage: "indexing:roads",
        }),
      )?.importedRows,
    ).toBeNull();
  });

  it("returns null for malformed payloads", () => {
    expect(parseRunEvent("not-json")).toBeNull();
  });

  it("detects terminal statuses", () => {
    expect(isTerminalRunStatus("completed")).toBe(true);
    expect(isTerminalRunStatus("running")).toBe(false);
  });
});
