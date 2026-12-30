import { describe, expect, it } from "vitest";

import type { RuleDto } from "../../../schemas";
import { resolveFillValue } from "../../../service/runs/resolve-source";

const row = {
  name: "Main St",
  "raw:city": "haifa",
  "raw:x": "34.78",
  "raw:y": "32.08",
  "raw:label": "  road  ",
};

function rule(overrides: Partial<RuleDto> = {}): RuleDto {
  return {
    id: "RUL-1",
    name: "trim",
    description: null,
    action: "fill",
    type: "transform",
    transform_key: "trim_text",
    default_params: {},
    applicable_types: ["text"],
    row_version: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("resolveFillValue", () => {
  it("reads inline sources only when the conditions match", () => {
    const isMatched = true;
    expect(
      resolveFillValue({
        link: { source_kind: "fixed", params: { value: "active" } },
        rule: null,
        row,
        isMatched,
      }),
    ).toBe("active");
    expect(
      resolveFillValue({
        link: { source_kind: "list_value", params: { code: "north" } },
        rule: null,
        row,
        isMatched,
      }),
    ).toBe("north");
    expect(
      resolveFillValue({
        link: { source_kind: "field", params: { field_key: "name" } },
        rule: null,
        row,
        isMatched,
      }),
    ).toBe("Main St");
    expect(
      resolveFillValue({
        link: { source_kind: "raw_field", params: { column: "city" } },
        rule: null,
        row,
        isMatched,
      }),
    ).toBe("haifa");
    expect(
      resolveFillValue({
        link: { source_kind: "fixed", params: { value: "active" } },
        rule: null,
        row,
        isMatched: false,
      }),
    ).toBeNull();
  });

  it("gives an empty string for a missing column", () => {
    expect(
      resolveFillValue({
        link: { source_kind: "raw_field", params: { column: "nope" } },
        rule: null,
        row,
        isMatched: true,
      }),
    ).toBe("");
  });

  it("answers a boolean output whether or not the conditions match", () => {
    const link = { source_kind: "bool" as const, params: {} };
    expect(resolveFillValue({ link, rule: null, row, isMatched: true })).toBe(
      "true",
    );
    expect(resolveFillValue({ link, rule: null, row, isMatched: false })).toBe(
      "false",
    );
    expect(
      resolveFillValue({
        link: { source_kind: "bool", params: { otherwise: "true" } },
        rule: null,
        row,
        isMatched: false,
      }),
    ).toBe("true");
  });

  it("runs a library transform on the chosen input field", () => {
    expect(
      resolveFillValue({
        link: { source_kind: "rule", params: { source_field: "raw:label" } },
        rule: rule(),
        row,
        isMatched: true,
      }),
    ).toBe("road");
  });

  it("builds a geometry from two columns", () => {
    expect(
      resolveFillValue({
        link: {
          source_kind: "rule",
          params: { x_column: "raw:x", y_column: "raw:y" },
        },
        rule: rule({ transform_key: "xy_to_wkt" }),
        row,
        isMatched: true,
      }),
    ).toBe("POINT(34.78 32.08)");
  });

  it("returns nothing when the transform has no value or the rule is missing", () => {
    expect(
      resolveFillValue({
        link: { source_kind: "rule", params: {} },
        rule: rule({ transform_key: "xy_to_wkt" }),
        row: {},
        isMatched: true,
      }),
    ).toBeNull();
    expect(
      resolveFillValue({
        link: { source_kind: "rule", params: {} },
        rule: null,
        row,
        isMatched: true,
      }),
    ).toBeNull();
  });

  it("returns nothing for a fill without a source", () => {
    expect(
      resolveFillValue({
        link: { source_kind: null, params: {} },
        rule: null,
        row,
        isMatched: true,
      }),
    ).toBeNull();
  });
});
