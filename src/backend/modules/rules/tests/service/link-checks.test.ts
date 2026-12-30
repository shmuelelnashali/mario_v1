import { describe, expect, it } from "vitest";

import { ValidationError } from "@/core/errors";

import type { RuleRow, RuleType } from "../../repository";
import {
  assertCheckFitsField,
  assertFieldRuleParams,
  assertFillFitsField,
  assertKnownTransform,
  assertRangeFitsField,
  defaultApplicableTypes,
  isValidPattern,
} from "../../service/link-checks";

function rule(overrides: Partial<RuleRow> = {}): RuleRow {
  return {
    id: "RUL-1",
    name: "r",
    description: null,
    action: "check",
    type: "regex",
    transform_key: null,
    default_params: {},
    applicable_types: ["text"],
    row_version: 1,
    created_at: new Date(0),
    updated_at: new Date(0),
    ...overrides,
  };
}

const text = { data_type: "text", type_params: {} } as const;
const wkt = { data_type: "wkt", type_params: {} } as const;
const short = { data_type: "short", type_params: {} } as const;

describe("defaultApplicableTypes", () => {
  it("covers every type for required and the typical types for range / regex", () => {
    const all = defaultApplicableTypes({
      action: "check",
      type: "required",
      transformKey: null,
    });
    expect(all).toHaveLength(8);
    expect(
      defaultApplicableTypes({
        action: "check",
        type: "range",
        transformKey: null,
      }),
    ).toEqual(["short", "long", "double", "date"]);
    expect(
      defaultApplicableTypes({
        action: "check",
        type: "regex",
        transformKey: null,
      }),
    ).toEqual(["text", "guid"]);
  });

  it("derives fill types from the transform output", () => {
    const types = defaultApplicableTypes({
      action: "fill",
      type: "transform",
      transformKey: "xy_to_wkt",
    });
    expect(types).toContain("wkt");
    expect(types).not.toContain("short");
  });

  it("limits boolean transform output to bool and text fields", () => {
    const types = defaultApplicableTypes({
      action: "fill",
      type: "transform",
      transformKey: "is_number",
    });
    expect(types.sort()).toEqual(["bool", "text"]);
  });
});

describe("assertKnownTransform", () => {
  it("accepts catalog keys and rejects unknown ones", () => {
    expect(() => assertKnownTransform("trim_text")).not.toThrow();
    expect(() => assertKnownTransform("nope")).toThrow(ValidationError);
  });
});

describe("assertCheckFitsField", () => {
  it("blocks a rule whose applicable_types lack the field type", () => {
    expect(() => assertCheckFitsField(rule(), text)).not.toThrow();
    expect(() => assertCheckFitsField(rule(), short)).toThrow(ValidationError);
  });
});

describe("assertFillFitsField", () => {
  it("checks fixed and list values against the field type", () => {
    expect(() =>
      assertFillFitsField(
        { sourceKind: "fixed", params: { value: "12" }, rule: null },
        short,
      ),
    ).not.toThrow();
    expect(() =>
      assertFillFitsField(
        { sourceKind: "fixed", params: { value: "abc" }, rule: null },
        short,
      ),
    ).toThrow(ValidationError);
    expect(() =>
      assertFillFitsField(
        { sourceKind: "list_value", params: { code: "abc" }, rule: null },
        short,
      ),
    ).toThrow(ValidationError);
  });

  it("allows boolean output only on bool and text fields", () => {
    const input = {
      sourceKind: "bool" as const,
      params: {},
      rule: null,
    };
    expect(() => assertFillFitsField(input, text)).not.toThrow();
    expect(() => assertFillFitsField(input, short)).toThrow(ValidationError);
  });

  it("checks a library transform's output type against the field", () => {
    const input = {
      sourceKind: "rule" as const,
      params: {},
      rule: { transform_key: "xy_to_wkt" },
    };
    expect(() => assertFillFitsField(input, wkt)).not.toThrow();
    expect(() => assertFillFitsField(input, short)).toThrow(ValidationError);
  });

  it("copies from fields without a type check", () => {
    expect(() =>
      assertFillFitsField(
        { sourceKind: "field", params: { field_key: "a" }, rule: null },
        short,
      ),
    ).not.toThrow();
  });
});

describe("assertFieldRuleParams", () => {
  it("validates range bounds and their order", () => {
    const range = rule({ type: "range" });
    expect(() =>
      assertFieldRuleParams({
        action: "check",
        sourceKind: null,
        rule: range,
        params: { min: 1, max: 5 },
      }),
    ).not.toThrow();
    expect(() =>
      assertFieldRuleParams({
        action: "check",
        sourceKind: null,
        rule: range,
        params: { min: 9, max: 5 },
      }),
    ).toThrow(ValidationError);
  });

  it("lets a rule's default params fill in what the link omits", () => {
    const regex = rule({ default_params: { pattern: "^\\d+$" } });
    expect(() =>
      assertFieldRuleParams({
        action: "check",
        sourceKind: null,
        rule: regex,
        params: {},
      }),
    ).not.toThrow();
  });

  it("rejects an invalid regular expression", () => {
    expect(() =>
      assertFieldRuleParams({
        action: "check",
        sourceKind: null,
        rule: rule(),
        params: { pattern: "(" },
      }),
    ).toThrow(ValidationError);
  });

  it("validates inline fill params by source", () => {
    expect(() =>
      assertFieldRuleParams({
        action: "fill",
        sourceKind: "fixed",
        rule: null,
        params: {},
      }),
    ).toThrow(ValidationError);
    expect(() =>
      assertFieldRuleParams({
        action: "fill",
        sourceKind: "fixed",
        rule: null,
        params: { value: "x" },
      }),
    ).not.toThrow();
  });

  it("validates transform params of a library fill", () => {
    const join = rule({
      action: "fill",
      type: "transform",
      transform_key: "join_generic_columns",
      applicable_types: [],
    });
    expect(() =>
      assertFieldRuleParams({
        action: "fill",
        sourceKind: "rule",
        rule: join,
        params: { columns: [] },
      }),
    ).toThrow(ValidationError);
  });
});

function checkRule(type: RuleType): RuleRow {
  return {
    id: "RUL-1",
    name: "r",
    description: null,
    action: "check",
    type,
    transform_key: null,
    default_params: {},
    applicable_types: ["text"],
    row_version: 1,
    created_at: new Date(0),
    updated_at: new Date(0),
  };
}

function paramsError(
  type: RuleType,
  params: Record<string, unknown>,
): ValidationError | null {
  try {
    assertFieldRuleParams({
      action: "check",
      sourceKind: null,
      rule: checkRule(type),
      params,
    });
    return null;
  } catch (error) {
    if (error instanceof ValidationError) return error;
    throw error;
  }
}

describe("assertFieldRuleParams on the added check types", () => {
  it("accepts valid params of each type", () => {
    expect(paramsError("required", {})).toBeNull();
    expect(paramsError("unique", { message: "כפול" })).toBeNull();
    expect(paramsError("length", { min_length: 2 })).toBeNull();
    expect(paramsError("forbidden", { values: ["N/A"] })).toBeNull();
    expect(
      paramsError("regex", { pattern: "\\d{4}", pattern_hint: "4 ספרות" }),
    ).toBeNull();
  });

  it("accepts length and forbidden without limits yet, as attached", () => {
    expect(paramsError("length", {})).toBeNull();
    expect(paramsError("forbidden", {})).toBeNull();
  });

  it("rejects length bounds in the wrong order or below zero", () => {
    expect(
      paramsError("length", { min_length: 9, max_length: 3 }),
    ).not.toBeNull();
    expect(paramsError("length", { min_length: -1 })).not.toBeNull();
  });

  it("rejects an empty forbidden value", () => {
    expect(paramsError("forbidden", { values: [" "] })).not.toBeNull();
  });

  it("names the pattern that does not compile", () => {
    expect(paramsError("regex", { pattern: "([" })?.fieldErrors).toEqual([
      { path: "params.pattern", message: "Not a valid regular expression" },
    ]);
  });
});

describe("assertRangeFitsField", () => {
  const range = rule({ type: "range", applicable_types: ["short", "date"] });
  const fits =
    (dataType: "short" | "date", params: Record<string, unknown>) => () =>
      assertRangeFitsField(range, params, { data_type: dataType });

  it("takes dates on a date field, with or without a time", () => {
    expect(
      fits("date", { min: "2020-01-01", max: "2024-12-31" }),
    ).not.toThrow();
    expect(fits("date", { max: "2024-12-31T18:00" })).not.toThrow();
  });

  it("refuses a number or a bad date on a date field", () => {
    expect(fits("date", { min: 5 })).toThrow(ValidationError);
    expect(fits("date", { min: "2024-13-40" })).toThrow(ValidationError);
    expect(fits("date", { max: "31/12/2024" })).toThrow(ValidationError);
  });

  it("refuses a date on a number field", () => {
    expect(fits("short", { max: "2024-01-01" })).toThrow(ValidationError);
    expect(fits("short", { min: 1, max: "40" })).not.toThrow();
  });

  it("refuses a start after the end, dates or numbers", () => {
    expect(fits("date", { min: "2025-01-01", max: "2024-01-01" })).toThrow(
      ValidationError,
    );
    expect(fits("short", { min: 9, max: 1 })).toThrow(ValidationError);
  });

  it("counts the library rule's default bounds under the link's", () => {
    const withDefault = rule({
      type: "range",
      default_params: { min: "2000-01-01" },
    });
    expect(() =>
      assertRangeFitsField(
        withDefault,
        { max: "1999-01-01" },
        { data_type: "date" },
      ),
    ).toThrow(ValidationError);
  });

  it("leaves other check types alone", () => {
    expect(() =>
      assertRangeFitsField(rule(), { min: "x" }, { data_type: "short" }),
    ).not.toThrow();
  });
});

describe("isValidPattern", () => {
  it("compiles a pattern the way the checks run it", () => {
    expect(isValidPattern("[א-ת]+")).toBe(true);
    expect(isValidPattern("(")).toBe(false);
    expect(isValidPattern("[a-z]+", "i")).toBe(true);
  });
});
