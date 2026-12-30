import { describe, expect, it } from "vitest";

import {
  createFieldRuleBodySchema,
  createRuleBodySchema,
  patchFieldRuleBodySchema,
  patchRuleBodySchema,
} from "../../schemas";

function issuePaths(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[] }[] };
}) {
  return (result.error?.issues ?? []).map((issue) => issue.path.join("."));
}

describe("createRuleBodySchema", () => {
  it("accepts a check and a transform fill", () => {
    expect(
      createRuleBodySchema.safeParse({
        name: "Phone",
        action: "check",
        type: "regex",
      }).success,
    ).toBe(true);
    expect(
      createRuleBodySchema.safeParse({
        name: "Upper",
        action: "fill",
        type: "transform",
        transform_key: "to_upper",
      }).success,
    ).toBe(true);
  });

  it("rejects a library fill that is not a transform", () => {
    const result = createRuleBodySchema.safeParse({
      name: "x",
      action: "fill",
      type: "regex",
    });
    expect(issuePaths(result)).toContain("type");
  });

  it("requires transform_key exactly for transform rules", () => {
    expect(
      issuePaths(
        createRuleBodySchema.safeParse({
          name: "x",
          action: "check",
          type: "transform",
        }),
      ),
    ).toContain("transform_key");
    expect(
      issuePaths(
        createRuleBodySchema.safeParse({
          name: "x",
          action: "check",
          type: "regex",
          transform_key: "trim_text",
        }),
      ),
    ).toContain("transform_key");
  });
});

describe("patchRuleBodySchema", () => {
  it("needs at least one field and never changes action or type", () => {
    expect(patchRuleBodySchema.safeParse({}).success).toBe(false);
    expect(patchRuleBodySchema.safeParse({ name: "n" }).success).toBe(true);
    const parsed = patchRuleBodySchema.parse({ name: "n", type: "regex" });
    expect(parsed).toEqual({ name: "n" });
  });
});

describe("createFieldRuleBodySchema", () => {
  const base = { table_field_id: "TFD-1" };

  it("accepts an inline fill, a library fill and a check", () => {
    expect(
      createFieldRuleBodySchema.safeParse({
        ...base,
        action: "fill",
        source_kind: "fixed",
        params: { value: "active" },
      }).success,
    ).toBe(true);
    expect(
      createFieldRuleBodySchema.safeParse({
        ...base,
        action: "fill",
        source_kind: "rule",
        rule_id: "RUL-1",
      }).success,
    ).toBe(true);
    expect(
      createFieldRuleBodySchema.safeParse({
        ...base,
        action: "check",
        rule_id: "RUL-2",
        severity: "warning",
      }).success,
    ).toBe(true);
  });

  it("requires a rule for checks and forbids fill-only fields on them", () => {
    expect(
      issuePaths(
        createFieldRuleBodySchema.safeParse({ ...base, action: "check" }),
      ),
    ).toContain("rule_id");
    expect(
      issuePaths(
        createFieldRuleBodySchema.safeParse({
          ...base,
          action: "check",
          rule_id: "RUL-2",
          source_kind: "fixed",
          write_mode: "overwrite",
        }),
      ),
    ).toEqual(expect.arrayContaining(["source_kind", "write_mode"]));
  });

  it("requires a source for fills and ties rule_id to the rule source", () => {
    expect(
      issuePaths(
        createFieldRuleBodySchema.safeParse({ ...base, action: "fill" }),
      ),
    ).toContain("source_kind");
    expect(
      issuePaths(
        createFieldRuleBodySchema.safeParse({
          ...base,
          action: "fill",
          source_kind: "rule",
        }),
      ),
    ).toContain("rule_id");
    expect(
      issuePaths(
        createFieldRuleBodySchema.safeParse({
          ...base,
          action: "fill",
          source_kind: "fixed",
          rule_id: "RUL-1",
          params: { value: "x" },
        }),
      ),
    ).toContain("rule_id");
  });

  it("validates inline params by source and keeps bool output overwriting", () => {
    expect(
      issuePaths(
        createFieldRuleBodySchema.safeParse({
          ...base,
          action: "fill",
          source_kind: "raw_field",
          params: {},
        }),
      ),
    ).toContain("params.column");
    expect(
      issuePaths(
        createFieldRuleBodySchema.safeParse({
          ...base,
          action: "fill",
          source_kind: "bool",
          write_mode: "only_empty",
        }),
      ),
    ).toContain("write_mode");
    expect(
      createFieldRuleBodySchema.safeParse({
        ...base,
        action: "fill",
        source_kind: "bool",
        params: { otherwise: "false" },
        conditions: [{ on: "raw:type", op: "equals", value: "a" }],
      }).success,
    ).toBe(true);
  });

  it("allows fills without conditions", () => {
    expect(
      createFieldRuleBodySchema.safeParse({
        ...base,
        action: "fill",
        source_kind: "field",
        params: { field_key: "name" },
      }).success,
    ).toBe(true);
  });
});

describe("patchFieldRuleBodySchema", () => {
  it("needs at least one field and ignores fixed ones", () => {
    expect(patchFieldRuleBodySchema.safeParse({}).success).toBe(false);
    expect(
      patchFieldRuleBodySchema.parse({ rank: 2, action: "check" }),
    ).toEqual({ rank: 2 });
  });
});
