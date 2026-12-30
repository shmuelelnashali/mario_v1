import { describe, expect, it } from "vitest";

import {
  cellIssues,
  isValidationStatus,
  rowIssues,
  worstSeverity,
} from "./validation";

const error = {
  field: "floors",
  rule_id: "R1",
  check: "range",
  severity: "error",
  reason: "too_big",
} as const;
const warning = { ...error, field: "name", severity: "warning" } as const;

describe("rowIssues", () => {
  it("reads the issues a row carries and drops malformed ones", () => {
    const row = { validation_issues: [error, { field: 1 }, null, warning] };
    expect(rowIssues(row)).toEqual([error, warning]);
  });

  it("is empty for a row never checked", () => {
    expect(rowIssues({ validation_issues: null })).toEqual([]);
    expect(rowIssues(undefined)).toEqual([]);
  });
});

describe("cellIssues", () => {
  it("keeps the issues of one field", () => {
    expect(cellIssues({ validation_issues: [error, warning] }, "name")).toEqual(
      [warning],
    );
  });
});

describe("worstSeverity", () => {
  it("is error over warning, and null when nothing failed", () => {
    expect(worstSeverity([warning, error])).toBe("error");
    expect(worstSeverity([warning])).toBe("warning");
    expect(worstSeverity([])).toBeNull();
  });
});

describe("isValidationStatus", () => {
  it("accepts the three statuses only", () => {
    expect(isValidationStatus("ok")).toBe(true);
    expect(isValidationStatus("bad")).toBe(false);
    expect(isValidationStatus(null)).toBe(false);
  });
});
