import { describe, expect, it } from "vitest";

import { compatibleRules, isFieldRuleCompatible } from "./compatible-rules";
import type { Rule } from "../api/rules-api";

const base: Rule = {
  id: "RUL-1",
  name: "Text only",
  description: null,
  action: "check",
  type: "regex",
  transform_key: null,
  default_params: {},
  applicable_types: ["text"],
  row_version: 1,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

const upper: Rule = {
  ...base,
  id: "RUL-2",
  name: "Upper",
  action: "fill",
  type: "transform",
  transform_key: "to_upper",
};

describe("compatibleRules", () => {
  it("filters by action and applicable_types", () => {
    expect(compatibleRules([base, upper], "check", "text")).toEqual([base]);
    expect(compatibleRules([base, upper], "fill", "text")).toEqual([upper]);
    expect(compatibleRules([base, upper], "check", "double")).toHaveLength(0);
  });
});

describe("isFieldRuleCompatible", () => {
  it("treats inline fills as compatible and checks the rule otherwise", () => {
    expect(isFieldRuleCompatible({ rule_id: null }, undefined, "double")).toBe(
      true,
    );
    expect(isFieldRuleCompatible({ rule_id: "RUL-1" }, base, "text")).toBe(
      true,
    );
    expect(isFieldRuleCompatible({ rule_id: "RUL-1" }, base, "double")).toBe(
      false,
    );
    expect(isFieldRuleCompatible({ rule_id: "RUL-X" }, undefined, "text")).toBe(
      false,
    );
  });
});
