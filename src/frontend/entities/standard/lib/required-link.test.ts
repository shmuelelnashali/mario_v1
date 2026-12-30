import { describe, expect, it } from "vitest";

import { findRequiredLink, findRequiredRule } from "./required-link";
import type { FieldRule } from "../api/field-rules-api";
import type { Rule } from "../api/rules-api";

const requiredRule: Rule = {
  id: "RUL-REQ",
  name: "Required",
  description: null,
  action: "check",
  type: "required",
  transform_key: null,
  default_params: {},
  applicable_types: ["text"],
  row_version: 1,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

const rangeRule: Rule = {
  ...requiredRule,
  id: "RUL-RANGE",
  name: "Range",
  type: "range",
};

const link: FieldRule = {
  id: "FRL-1",
  catalog_id: "CAT-1",
  table_field_id: "TF-1",
  action: "check",
  rule_id: "RUL-REQ",
  source_kind: null,
  params: {},
  conditions: [],
  rank: 0,
  write_mode: null,
  severity: "error",
  is_active: true,
  row_version: 1,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

describe("findRequiredLink", () => {
  it("returns the required link for the field", () => {
    expect(
      findRequiredLink({
        links: [link],
        rules: [requiredRule, rangeRule],
        tableFieldId: "TF-1",
      }),
    ).toEqual({ link, rule: requiredRule });
  });

  it("ignores non-required rules on the same field", () => {
    expect(
      findRequiredLink({
        links: [{ ...link, rule_id: "RUL-RANGE" }],
        rules: [requiredRule, rangeRule],
        tableFieldId: "TF-1",
      }),
    ).toBeNull();
  });
});

describe("findRequiredRule", () => {
  it("picks the shared required rule of the library", () => {
    expect(findRequiredRule([rangeRule, requiredRule])?.id).toBe("RUL-REQ");
  });
});
