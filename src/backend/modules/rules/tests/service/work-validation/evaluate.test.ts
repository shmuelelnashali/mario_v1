import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  checksFingerprint,
  compileChecks,
  hasChecks,
  evaluateRow,
  uniqueChecks,
  type DuplicateLookup,
  type ValidationCheck,
  type ValidationChecksByTable,
  type ValidationPlan,
} from "../../../service/work-validation/evaluate";

const TABLE = "CTB-1";

function check(
  overrides: Partial<ValidationCheck> & Pick<ValidationCheck, "checkType">,
): ValidationCheck {
  return {
    tableId: TABLE,
    fieldKey: "floors",
    dataType: "short",
    ruleId: `RUL-${overrides.checkType}`,
    severity: "error",
    params: {},
    conditions: [],
    ...overrides,
  };
}

function checksOf(...checks: ValidationCheck[]): ValidationChecksByTable {
  return new Map([[TABLE, checks]]);
}

const noDuplicates: DuplicateLookup = () => 1;

/** Only the rule checks: no system checks (no fields) and no routes. */
function planOf(
  checks: ValidationChecksByTable,
  more: Partial<ValidationPlan> = {},
): ValidationPlan {
  return {
    checks,
    fieldsByTable: new Map(),
    tablesByField: new Map(),
    routes: [],
    ...more,
  };
}

function run(
  checks: ValidationChecksByTable,
  fields: Record<string, string | null>,
  duplicates: DuplicateLookup = noDuplicates,
) {
  return evaluateRow({
    plan: planOf(checks),
    row: { target_table_id: TABLE, fields },
    duplicates,
  });
}

describe("evaluateRow", () => {
  it("checks a row without a target table against the tables' checks", () => {
    const result = evaluateRow({
      plan: planOf(checksOf(check({ checkType: "required" })), {
        tablesByField: new Map([["floors", [TABLE]]]),
      }),
      row: { target_table_id: null, fields: { floors: "NONE" } },
      duplicates: noDuplicates,
    });
    expect(result).toEqual([
      expect.objectContaining({ field: "floors", reason: "empty" }),
    ]);
  });

  it("leaves a row without a target table unchecked when the catalog has no checks", () => {
    const result = evaluateRow({
      plan: planOf(new Map()),
      row: { target_table_id: null, fields: { floors: null } },
      duplicates: noDuplicates,
    });
    expect(result).toBeNull();
  });

  it("returns [] for a table without checks", () => {
    expect(run(new Map(), { floors: "" })).toEqual([]);
  });

  describe("required", () => {
    const checks = checksOf(check({ checkType: "required" }));

    it.each([null, "", "   ", "NONE", "null", " N/A "])(
      "fails on %j",
      (value) => {
        expect(run(checks, { floors: value })).toEqual([
          expect.objectContaining({
            field: "floors",
            check: "required",
            reason: "empty",
            severity: "error",
          }),
        ]);
      },
    );

    it("passes on a value", () => {
      expect(run(checks, { floors: "3" })).toEqual([]);
    });

    describe("on a hierarchy level", () => {
      const tree = {
        tableId: TABLE,
        fields: [
          { fieldKey: "use", parentFieldKey: null },
          { fieldKey: "kind", parentFieldKey: "use" },
        ],
        edges: [
          {
            fieldKey: "use",
            code: "SHOP",
            parentFieldKey: "",
            parentCode: "",
            sortOrder: 0,
          },
          {
            fieldKey: "use",
            code: "EMPTY",
            parentFieldKey: "",
            parentCode: "",
            sortOrder: 1,
          },
          {
            fieldKey: "kind",
            code: "KIOSK",
            parentFieldKey: "use",
            parentCode: "SHOP",
            sortOrder: 0,
          },
        ],
      };
      const kindRequired = checksOf(
        check({ checkType: "required", fieldKey: "kind" }),
      );
      const runIn = (fields: Record<string, string | null>) =>
        evaluateRow({
          plan: planOf(kindRequired),
          trees: new Map([[TABLE, tree]]),
          row: { target_table_id: TABLE, fields },
          duplicates: noDuplicates,
        });

      it("passes when the chosen parent has no values below it", () => {
        expect(runIn({ use: "EMPTY", kind: null })).toEqual([]);
      });

      it("fails when there are values to choose from", () => {
        expect(runIn({ use: "SHOP", kind: null })).toEqual([
          expect.objectContaining({ field: "kind", reason: "empty" }),
        ]);
      });
    });

    it("keeps the NONE-like value it saw", () => {
      expect(run(checks, { floors: "None" })?.[0]?.value).toBe("None");
    });
  });

  describe("range", () => {
    const checks = checksOf(
      check({ checkType: "range", params: { min: 1, max: 40 } }),
    );

    it("accepts the bounds themselves", () => {
      expect(run(checks, { floors: "1" })).toEqual([]);
      expect(run(checks, { floors: "40" })).toEqual([]);
    });

    it("flags a value above max with the limit", () => {
      expect(run(checks, { floors: "55" })).toEqual([
        expect.objectContaining({ reason: "too_big", limit: 40, value: "55" }),
      ]);
    });

    it("flags a value below min", () => {
      expect(run(checks, { floors: "0" })?.[0]).toMatchObject({
        reason: "too_small",
        limit: 1,
      });
    });

    it("flags text that is not a number", () => {
      expect(run(checks, { floors: "three" })?.[0]?.reason).toBe("not_number");
      expect(run(checks, { floors: "0x10" })?.[0]?.reason).toBe("not_number");
    });

    it("reads decimals and signs", () => {
      expect(run(checks, { floors: " 2.5 " })).toEqual([]);
      expect(run(checks, { floors: "-3" })?.[0]?.reason).toBe("too_small");
    });

    it("checks only the bound that is set", () => {
      const onlyMax = checksOf(
        check({ checkType: "range", params: { max: 10 } }),
      );
      expect(run(onlyMax, { floors: "-1000" })).toEqual([]);
      expect(run(onlyMax, { floors: "11" })?.[0]?.reason).toBe("too_big");
    });

    it("lets an empty cell pass (only required flags empty)", () => {
      expect(run(checks, { floors: "" })).toEqual([]);
      expect(run(checks, { floors: null })).toEqual([]);
    });
  });

  describe("length", () => {
    const checks = checksOf(
      check({
        checkType: "length",
        fieldKey: "name",
        params: { min_length: 2, max_length: 5 },
      }),
    );

    it("counts characters of the trimmed text", () => {
      expect(run(checks, { name: "  ab  " })).toEqual([]);
      expect(run(checks, { name: "שלום" })).toEqual([]);
    });

    it("flags too short and too long", () => {
      expect(run(checks, { name: "a" })?.[0]).toMatchObject({
        reason: "too_short",
        limit: 2,
      });
      expect(run(checks, { name: "abcdef" })?.[0]).toMatchObject({
        reason: "too_long",
        limit: 5,
      });
    });
  });

  describe("regex", () => {
    const checks = checksOf(
      check({
        checkType: "regex",
        fieldKey: "file_no",
        params: { pattern: "[A-Z]{2}-\\d{4}", pattern_hint: "AB-1234" },
      }),
    );

    it("must match the whole value", () => {
      expect(run(checks, { file_no: "AB-1234" })).toEqual([]);
      expect(run(checks, { file_no: "xAB-1234x" })?.[0]).toMatchObject({
        reason: "no_match",
        limit: "AB-1234",
      });
    });

    it("shows the pattern when there is no hint", () => {
      const bare = checksOf(
        check({ checkType: "regex", params: { pattern: "\\d+" } }),
      );
      expect(run(bare, { floors: "x" })?.[0]?.limit).toBe("\\d+");
    });

    it("skips a pattern that does not compile", () => {
      const broken = checksOf(
        check({ checkType: "regex", params: { pattern: "([" } }),
      );
      expect(run(broken, { floors: "anything" })).toEqual([]);
    });
  });

  describe("forbidden", () => {
    const checks = checksOf(
      check({
        checkType: "forbidden",
        fieldKey: "name",
        params: { values: ["לא ידוע", "Unknown"] },
      }),
    );

    it("flags a listed value, ignoring case and spaces", () => {
      expect(run(checks, { name: " unknown " })?.[0]?.reason).toBe("forbidden");
      expect(run(checks, { name: "לא ידוע" })?.[0]?.reason).toBe("forbidden");
    });

    it("passes any other value", () => {
      expect(run(checks, { name: "בית ספר" })).toEqual([]);
    });
  });

  describe("unique", () => {
    const checks = checksOf(check({ checkType: "unique", fieldKey: "code" }));

    it("flags a value other rows hold, with the count", () => {
      const lookup: DuplicateLookup = (_c, value) => (value === "7" ? 3 : 1);
      expect(run(checks, { code: " 7 " }, lookup)?.[0]).toMatchObject({
        reason: "duplicate",
        count: 3,
        value: "7",
      });
      expect(run(checks, { code: "8" }, lookup)).toEqual([]);
    });

    it("never flags an empty cell", () => {
      const everything: DuplicateLookup = () => 99;
      expect(run(checks, { code: "" }, everything)).toEqual([]);
    });
  });

  it("runs every check of a field and reports each failure", () => {
    const checks = checksOf(
      check({ checkType: "range", params: { max: 40 } }),
      check({
        checkType: "forbidden",
        params: { values: ["99"] },
        severity: "warning",
      }),
    );
    expect(run(checks, { floors: "99" })?.map((i) => i.reason)).toEqual([
      "too_big",
      "forbidden",
    ]);
    expect(run(checks, { floors: "99" })?.[1]?.severity).toBe("warning");
  });

  it("runs a check only on rows its conditions match", () => {
    const checks = checksOf(
      check({
        checkType: "required",
        conditions: [{ on: "kind", op: "equals", value: "RESIDENTIAL" }],
      }),
    );
    expect(run(checks, { kind: "RESIDENTIAL", floors: "" })).toHaveLength(1);
    expect(run(checks, { kind: "PUBLIC", floors: "" })).toEqual([]);
  });

  it("carries the link's own message, trimmed", () => {
    const checks = checksOf(
      check({
        checkType: "required",
        params: { message: "  חובה למלא קומות  " },
      }),
    );
    expect(run(checks, { floors: "" })?.[0]?.message).toBe("חובה למלא קומות");
  });

  it("keeps at most 200 characters of the value", () => {
    const checks = checksOf(
      check({ checkType: "length", params: { max_length: 3 } }),
    );
    expect(run(checks, { floors: "x".repeat(500) })?.[0]?.value).toHaveLength(
      200,
    );
  });
});

describe("compileChecks", () => {
  const snapshot = {
    tables: [
      { table_id: "CTB-1", table_key: "buildings", name: "Buildings" },
      { table_id: "CTB-2", table_key: "parks", name: "Parks" },
    ],
    fields: [
      {
        table_key: "buildings",
        field_key: "floors",
        physical_name: "bld_floors",
        data_type: "short",
        type_params: {},
        fill_mode: "manual",
        is_id: false,
        sort_order: 0,
        parent_field_key: null,
        depth: 0,
      },
    ],
    rules: [
      {
        id: "RUL-R",
        name: "range",
        description: null,
        action: "check",
        type: "range",
        transform_key: null,
        default_params: {},
        applicable_types: ["short"],
      },
      {
        id: "RUL-T",
        name: "transform",
        description: null,
        action: "check",
        type: "transform",
        transform_key: "trim",
        default_params: {},
        applicable_types: ["text"],
      },
      {
        id: "RUL-U",
        name: "unique",
        description: null,
        action: "check",
        type: "unique",
        transform_key: null,
        default_params: {},
        applicable_types: ["short"],
      },
    ],
    table_routes: [],
    field_rules: [
      {
        table_key: "buildings",
        field_key: "floors",
        action: "check",
        rule_id: "RUL-R",
        source_kind: null,
        severity: "warning",
        params: { max: 40 },
        conditions: [],
        rank: 0,
        write_mode: null,
        is_active: true,
      },
      {
        table_key: "buildings",
        field_key: "floors",
        action: "check",
        rule_id: "RUL-T",
        source_kind: null,
        severity: "error",
        params: {},
        conditions: [],
        rank: 0,
        write_mode: null,
        is_active: true,
      },
      {
        table_key: "buildings",
        field_key: "floors",
        action: "check",
        rule_id: "RUL-U",
        source_kind: null,
        severity: "error",
        params: {},
        conditions: [],
        rank: 0,
        write_mode: null,
        is_active: true,
      },
      {
        table_key: "buildings",
        field_key: "missing_field",
        action: "check",
        rule_id: "RUL-R",
        source_kind: null,
        severity: "error",
        params: {},
        conditions: [],
        rank: 0,
        write_mode: null,
        is_active: true,
      },
    ],
  };

  it("resolves links to the table id and the work column", () => {
    const checks = compileChecks(snapshot);
    expect(checks.get("CTB-1")?.[0]).toEqual({
      tableId: "CTB-1",
      fieldKey: "bld_floors",
      dataType: "short",
      ruleId: "RUL-R",
      checkType: "range",
      severity: "warning",
      params: { max: 40 },
      conditions: [],
    });
  });

  it("drops transform rules and links to unknown fields", () => {
    const checks = compileChecks(snapshot);
    expect(checks.get("CTB-1")?.map((c) => c.ruleId)).toEqual([
      "RUL-R",
      "RUL-U",
    ]);
    expect(checks.has("CTB-2")).toBe(false);
  });

  it("keeps no separate checks for the rows without a table", () => {
    expect([...compileChecks(snapshot).keys()]).toEqual(["CTB-1"]);
  });

  it("changes the fingerprint when a route changes", () => {
    const routed = {
      ...snapshot,
      table_routes: [
        {
          table_key: "parks",
          name: "green",
          conditions: [],
          rank: 0,
          is_active: true,
        },
      ],
    };
    expect(checksFingerprint(routed)).not.toBe(checksFingerprint(snapshot));
  });

  it("gives the same fingerprint to the same rules", () => {
    expect(checksFingerprint(snapshot)).toBe(
      checksFingerprint(structuredClone(snapshot)),
    );
  });

  it("changes the fingerprint when a rule's params change", () => {
    const edited = structuredClone(snapshot);
    const [first] = edited.field_rules;
    if (!first) throw new Error("expected a link");
    first.params = { max: 41 };
    expect(checksFingerprint(edited)).not.toBe(checksFingerprint(snapshot));
  });

  it("changes the fingerprint when a rule is removed", () => {
    const fewer = {
      ...snapshot,
      field_rules: snapshot.field_rules.slice(1),
    };
    expect(checksFingerprint(fewer)).not.toBe(checksFingerprint(snapshot));
  });

  it("knows whether the catalog has anything to check", () => {
    expect(hasChecks(snapshot)).toBe(true);
    // The system checks run on every field, rules or not.
    expect(hasChecks({ ...snapshot, field_rules: [] })).toBe(true);
    expect(hasChecks({ ...snapshot, field_rules: [], fields: [] })).toBe(false);
  });

  it("lists the unique checks, of the tables and of the unassigned rows", () => {
    expect(
      uniqueChecks(compileChecks(snapshot)).map((c) => [c.tableId, c.ruleId]),
    ).toEqual([
      ["CTB-1", "RUL-U"],
      [null, "RUL-U"],
    ]);
  });
});

describe("compileChecks on field rules", () => {
  const base = {
    table_routes: [],
    tables: [{ table_id: "CTB-1", table_key: "buildings", name: "Buildings" }],
    fields: [
      {
        table_key: "buildings",
        field_key: "built",
        physical_name: "bld_built",
        data_type: "date",
        type_params: {},
        fill_mode: "manual",
        is_id: false,
        sort_order: 0,
        parent_field_key: null,
        depth: 0,
      },
    ],
    rules: [
      {
        id: "RUL-R",
        name: "range",
        description: null,
        action: "check",
        type: "range",
        transform_key: null,
        default_params: { min: "2000-01-01" },
        applicable_types: ["date"],
      },
    ],
  };
  const rule = {
    table_key: "buildings",
    field_key: "built",
    action: "check",
    rule_id: "RUL-R",
    source_kind: null,
    severity: null,
    params: { max: "2020-12-31" },
    conditions: [],
    rank: 0,
    write_mode: null,
    is_active: true,
  };

  it("skips inactive checks and fills", () => {
    const checks = compileChecks({
      ...base,
      field_rules: [
        { ...rule, is_active: false },
        { ...rule, action: "fill", source_kind: "rule" },
      ],
    });
    expect(checks.size).toBe(0);
  });

  it("puts the field rule's params over the library defaults, as an error by default", () => {
    const [only] = compileChecks({ ...base, field_rules: [rule] }).get(
      "CTB-1",
    ) ?? [null];
    expect(only).toMatchObject({
      dataType: "date",
      severity: "error",
      params: { min: "2000-01-01", max: "2020-12-31" },
    });
  });

  it("compares a date range as dates", () => {
    const checks = compileChecks({ ...base, field_rules: [rule] });
    const date = (built: string) =>
      evaluateRow({
        plan: planOf(checks),
        row: { target_table_id: "CTB-1", fields: { bld_built: built } },
        duplicates: noDuplicates,
      });
    expect(date("2010-06-01")).toEqual([]);
    expect(date("1999-12-31")).toEqual([
      expect.objectContaining({ reason: "too_small", limit: "2000-01-01" }),
    ]);
    expect(date("2021-01-01")).toEqual([
      expect.objectContaining({ reason: "too_big", limit: "2020-12-31" }),
    ]);
  });
});
