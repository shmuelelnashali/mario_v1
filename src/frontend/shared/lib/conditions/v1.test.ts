import { describe, expect, it } from "vitest";

import {
  conditionValueProblem,
  conditionsV1Schema,
  createEmptyCondition,
  isOrderOp,
  isValueLessOp,
  joinBetween,
  splitBetween,
} from "./v1";

describe("conditions v1", () => {
  it("treats is_empty / not_empty as value-less", () => {
    expect(isValueLessOp("is_empty")).toBe(true);
    expect(isValueLessOp("equals")).toBe(false);
  });

  it("rejects more than 100 atoms", () => {
    const tooMany = Array.from({ length: 101 }, () => createEmptyCondition());
    expect(conditionsV1Schema.safeParse(tooMany).success).toBe(false);
  });

  it("tells order ops apart from text ones", () => {
    expect(isOrderOp("between")).toBe(true);
    expect(isOrderOp("lte")).toBe(true);
    expect(isOrderOp("contains")).toBe(false);
  });

  it("keeps between's bounds as min|max", () => {
    expect(joinBetween("4", "12")).toBe("4|12");
    expect(splitBetween("4|12")).toEqual(["4", "12"]);
    expect(splitBetween(undefined)).toEqual(["", ""]);
  });

  it.each([
    ["gt", "5", null],
    ["lt", "2024-01-01", null],
    ["gte", "2024-01-01T10:00", null],
    ["lt", "abc", "notComparable"],
    ["lt", "", "notComparable"],
    ["between", "4|12", null],
    ["between", "2024-01-01|2024-12-31", null],
    ["between", "12|4", "between"],
    ["between", "4|2024-01-01", "between"],
    ["between", "4|", "between"],
    ["equals", "anything", null],
  ] as const)("finds the problem of %s %j: %s", (op, value, expected) => {
    expect(conditionValueProblem({ op, value })).toBe(expected);
  });
});
