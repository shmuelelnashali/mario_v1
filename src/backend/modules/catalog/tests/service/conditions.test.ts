import { describe, expect, it } from "vitest";

import { ValidationError } from "@/core/errors";

import { betweenOf, comparableOf } from "../../schemas";
import {
  assertConditionValues,
  compileConditionsToSql,
  evaluateConditions,
  nextRowVersion,
  parseConditionsV1,
} from "../../service/conditions";

type Op = "gt" | "gte" | "lt" | "lte" | "between";
type Case = { value: string; op: Op; bound: string; expected: boolean };

function holds(value: string | null, op: Op, bound: string): boolean {
  return evaluateConditions({ x: value }, [{ on: "x", op, value: bound }]);
}

describe("evaluateConditions", () => {
  it("matches empty conditions", () => {
    expect(evaluateConditions({ a: "1" }, [])).toBe(true);
  });

  it("ANDs same grp and ORs different grp", () => {
    const conditions = [
      { on: "a", op: "equals" as const, value: "1", grp: 0 },
      { on: "b", op: "equals" as const, value: "2", grp: 0 },
      { on: "a", op: "equals" as const, value: "9", grp: 1 },
    ];
    expect(evaluateConditions({ a: "1", b: "2" }, conditions)).toBe(true);
    expect(evaluateConditions({ a: "9", b: "x" }, conditions)).toBe(true);
    expect(evaluateConditions({ a: "1", b: "x" }, conditions)).toBe(false);
  });

  it("handles one_of and empty", () => {
    expect(
      evaluateConditions({ x: "B" }, [
        { on: "x", op: "one_of", value: "a | b | c" },
      ]),
    ).toBe(true);
    expect(evaluateConditions({ x: "" }, [{ on: "x", op: "is_empty" }])).toBe(
      true,
    );
  });

  it("handles contains and not_one_of", () => {
    expect(
      evaluateConditions({ name: "Main Road" }, [
        { on: "name", op: "contains", value: "road" },
      ]),
    ).toBe(true);
    expect(
      evaluateConditions({ x: "z" }, [
        { on: "x", op: "not_one_of", value: "a | b" },
      ]),
    ).toBe(true);
  });
});

describe("evaluateConditions with an order", () => {
  it.each<Case>([
    { value: "5", op: "gt", bound: "3", expected: true },
    { value: "3", op: "gt", bound: "3", expected: false },
    { value: "3", op: "gte", bound: "3", expected: true },
    { value: "2.5", op: "lt", bound: "3", expected: true },
    { value: "3", op: "lte", bound: "3", expected: true },
    { value: "-1", op: "lt", bound: "0", expected: true },
  ])("compares $value $op $bound as numbers ($expected)", (row) => {
    expect(holds(row.value, row.op, row.bound)).toBe(row.expected);
  });

  it("compares numbers as numbers, not as text", () => {
    // As text "10" < "9"; as numbers it is greater.
    expect(holds("10", "gt", "9")).toBe(true);
  });

  it.each<Case>([
    { value: "2024-05-01", op: "gt", bound: "2024-01-01", expected: true },
    { value: "2023-12-31", op: "gte", bound: "2024-01-01", expected: false },
    {
      value: "2024-01-01T10:00",
      op: "gt",
      bound: "2024-01-01",
      expected: true,
    },
    {
      value: "2024-01-01 09:00:00",
      op: "lt",
      bound: "2024-01-01T10:00",
      expected: true,
    },
    {
      value: "2024-01-01T12:00+02:00",
      op: "lt",
      bound: "2024-01-01T11:00",
      expected: true,
    },
  ])("compares $value $op $bound as dates ($expected)", (row) => {
    expect(holds(row.value, row.op, row.bound)).toBe(row.expected);
  });

  it("never matches a value of another kind, or none", () => {
    expect(holds("abc", "lt", "5")).toBe(false);
    expect(holds("", "lt", "5")).toBe(false);
    expect(holds(null, "lt", "5")).toBe(false);
    expect(holds("2024-01-01", "gt", "5")).toBe(false);
    expect(holds("7", "gt", "2024-01-01")).toBe(false);
  });

  it("takes a value with spaces around it", () => {
    expect(holds(" 7 ", "gt", "5")).toBe(true);
  });

  it("includes both bounds of between", () => {
    expect(holds("4", "between", "4|12")).toBe(true);
    expect(holds("12", "between", "4|12")).toBe(true);
    expect(holds("13", "between", "4|12")).toBe(false);
    expect(holds("2024-06-01", "between", "2024-01-01|2024-12-31")).toBe(true);
    expect(holds("2025-01-01", "between", "2024-01-01|2024-12-31")).toBe(false);
    expect(holds("6", "between", "2024-01-01|2024-12-31")).toBe(false);
  });
});

describe("comparableOf / betweenOf", () => {
  it("reads numbers and dates, and nothing else", () => {
    expect(comparableOf("1e3")).toEqual({ kind: "number", at: 1000 });
    expect(comparableOf("2024-01-01")?.kind).toBe("date");
    expect(comparableOf("2024-13-45")).toBeNull();
    expect(comparableOf("2024-02-30")).toBeNull();
    expect(comparableOf("2024-02-29")?.kind).toBe("date");
    expect(comparableOf("01/02/2024")).toBeNull();
    expect(comparableOf("")).toBeNull();
  });

  it("reads a time with no zone as UTC", () => {
    expect(comparableOf("2024-01-01T10:00")?.at).toBe(
      Date.UTC(2024, 0, 1, 10, 0),
    );
  });

  it("wants two bounds of one kind, the first not after the second", () => {
    expect(betweenOf("1|5")).not.toBeNull();
    expect(betweenOf("5|1")).toBeNull();
    expect(betweenOf("1")).toBeNull();
    expect(betweenOf("1|2024-01-01")).toBeNull();
    expect(betweenOf("1|2|3")).toBeNull();
  });
});

describe("compileConditionsToSql", () => {
  it("compiles an order on numbers with the bound as a param", () => {
    const compiled = compileConditionsToSql([
      { on: "floors", op: "gt", value: "3" },
    ]);
    expect(compiled.sql).toContain("> $1::numeric");
    expect(compiled.params).toEqual([3]);
  });

  it("compiles an order on dates in plain SQL, with the bounds in ms", () => {
    const compiled = compileConditionsToSql([
      { on: "built", op: "between", value: "2024-01-01|2024-12-31" },
    ]);
    // No helper function: the work DB dropped the try_cast_* ones (0015).
    expect(compiled.sql).not.toContain("try_cast");
    expect(compiled.sql).toContain("make_date");
    expect(compiled.sql).toContain("BETWEEN");
    expect(compiled.params).toEqual([
      Date.UTC(2024, 0, 1),
      Date.UTC(2024, 11, 31),
    ]);
  });

  it("compiles equals with params", () => {
    const compiled = compileConditionsToSql([
      { on: "name", op: "equals", value: " Road " },
    ]);
    expect(compiled.sql).toContain("$1");
    expect(compiled.params).toEqual(["road"]);
  });

  it("compiles empty conditions as true", () => {
    expect(compileConditionsToSql([])).toEqual({ sql: "true", params: [] });
  });
});

describe("parseConditionsV1", () => {
  it("parses ConditionsV1 atoms", () => {
    expect(
      parseConditionsV1([
        { on: "category", op: "equals", value: "road", grp: 1 },
      ]),
    ).toEqual([{ on: "category", op: "equals", value: "road", grp: 1 }]);
  });

  it("rejects an order value that is no number or date", () => {
    expect(() =>
      parseConditionsV1([{ on: "x", op: "gt", value: "abc" }]),
    ).toThrow(ValidationError);
    expect(() =>
      parseConditionsV1([{ on: "x", op: "between", value: "9|1" }]),
    ).toThrow(ValidationError);
  });

  it("rejects invalid ConditionsV1", () => {
    expect(() => parseConditionsV1([{ on: "x", op: "nope" }])).toThrow(
      ValidationError,
    );
  });
});

describe("assertConditionValues", () => {
  it("names the bad value's place in the conditions", () => {
    try {
      assertConditionValues([
        { on: "a", op: "equals", value: "x" },
        { on: "b", op: "lt", value: "soon" },
      ]);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).fieldErrors).toEqual([
        expect.objectContaining({ path: "conditions.1.value" }),
      ]);
    }
  });

  it("passes good conditions", () => {
    expect(() =>
      assertConditionValues([{ on: "a", op: "between", value: "1|2" }]),
    ).not.toThrow();
  });
});

describe("nextRowVersion", () => {
  it("increments row versions", () => {
    expect(nextRowVersion(1)).toBe(2);
  });
});
