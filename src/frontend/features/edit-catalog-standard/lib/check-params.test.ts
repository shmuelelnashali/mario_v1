import { describe, expect, it } from "vitest";

import { copy } from "@/shared/copy";

import { checkParamsProblem, previewIssue } from "./check-params";

const missing = copy.rules.link.paramsMissing;

describe("checkParamsProblem", () => {
  it("asks for a bound on range and length", () => {
    expect(checkParamsProblem("range", {})).toBe(missing.range);
    expect(checkParamsProblem("length", { min_length: " " })).toBe(
      missing.length,
    );
    expect(checkParamsProblem("range", { max: "40" })).toBeNull();
  });

  it("rejects bounds in the wrong order", () => {
    expect(checkParamsProblem("range", { min: "10", max: "5" })).toBe(
      missing.rangeOrder,
    );
    expect(
      checkParamsProblem("length", { min_length: "8", max_length: "2" }),
    ).toBe(missing.lengthOrder);
  });

  it("needs a pattern that compiles the way the checks run it", () => {
    expect(checkParamsProblem("regex", { pattern: "" })).toBe(missing.regex);
    expect(checkParamsProblem("regex", { pattern: "(" })).toBe(missing.regex);
    expect(checkParamsProblem("regex", { pattern: "\\d{3}" })).toBeNull();
  });

  it("needs at least one forbidden value", () => {
    expect(checkParamsProblem("forbidden", { values: "\n \n" })).toBe(
      missing.forbidden,
    );
    expect(checkParamsProblem("forbidden", { values: "x" })).toBeNull();
  });

  it("has nothing to ask of checks without limits", () => {
    expect(checkParamsProblem("required", {})).toBeNull();
    expect(checkParamsProblem("unique", {})).toBeNull();
    expect(checkParamsProblem("transform", {})).toBeNull();
  });
});

describe("previewIssue", () => {
  it("samples a value just past the bound", () => {
    expect(
      previewIssue({
        checkType: "range",
        severity: "error",
        values: { max: "40" },
      }),
    ).toMatchObject({ reason: "too_big", value: "41", limit: 40 });
    expect(
      previewIssue({
        checkType: "length",
        severity: "warning",
        values: { min_length: "3" },
      }),
    ).toMatchObject({ reason: "too_short", value: "xx", limit: 3 });
  });

  it("shows the pattern hint instead of the pattern", () => {
    expect(
      previewIssue({
        checkType: "regex",
        severity: "error",
        values: { pattern: "[A-Z]{2}-\\d{4}", pattern_hint: "2 אותיות, מקף" },
      }),
    ).toMatchObject({ reason: "no_match", limit: "2 אותיות, מקף" });
  });

  it("carries the link's own message", () => {
    expect(
      previewIssue({
        checkType: "required",
        severity: "error",
        values: { message: " נא למלא " },
      }),
    ).toMatchObject({ reason: "empty", message: "נא למלא" });
  });

  it("has no sample until the check can fail", () => {
    expect(
      previewIssue({ checkType: "range", severity: "error", values: {} }),
    ).toBeNull();
    expect(
      previewIssue({ checkType: "transform", severity: "error", values: {} }),
    ).toBeNull();
  });

  it("samples a forbidden value and a duplicate", () => {
    expect(
      previewIssue({
        checkType: "forbidden",
        severity: "error",
        values: { values: "\n  אסור \nעוד" },
      }),
    ).toMatchObject({ reason: "forbidden", value: "אסור" });
    expect(
      previewIssue({ checkType: "unique", severity: "error", values: {} }),
    ).toMatchObject({ reason: "duplicate", count: 2 });
  });
});

describe("a date field's range", () => {
  const missing = copy.rules.link.paramsMissing;
  const problem = (values: Record<string, string>) =>
    checkParamsProblem("range", values, "date");

  it("wants a bound, a real date, and a start not after the end", () => {
    expect(problem({})).toBe(missing.rangeDate);
    expect(problem({ min: "2024-02-30" })).toBe(missing.rangeDateInvalid);
    expect(problem({ min: "5" })).toBe(missing.rangeDateInvalid);
    expect(problem({ min: "2025-01-01", max: "2024-01-01" })).toBe(
      missing.rangeDateOrder,
    );
    expect(problem({ min: "2024-01-01", max: "2024-12-31" })).toBeNull();
    expect(problem({ max: "2024-12-31T18:30" })).toBeNull();
  });

  it("samples the day after the end, in the bound's own format", () => {
    const sample = (values: Record<string, string>) =>
      previewIssue({
        checkType: "range",
        severity: "error",
        values,
        dataType: "date",
      });
    expect(sample({ max: "2024-12-31" })).toMatchObject({
      reason: "too_big",
      value: "2025-01-01",
      limit: "2024-12-31",
    });
    expect(sample({ min: "2024-01-01T08:00" })).toMatchObject({
      reason: "too_small",
      value: "2023-12-31T08:00",
    });
  });
});
