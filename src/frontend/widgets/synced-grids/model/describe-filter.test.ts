import { describe, expect, it } from "vitest";

import { describeColumnFilter } from "./describe-filter";

describe("describeColumnFilter", () => {
  it("spells a text condition as operator and value", () => {
    const result = describeColumnFilter({
      filterType: "text",
      type: "contains",
      filter: "סבא",
    });

    expect(result.clauses).toEqual(["מכיל סבא"]);
  });

  it("shows only the operator when it compares against nothing", () => {
    const result = describeColumnFilter({ filterType: "text", type: "blank" });

    expect(result.clauses).toEqual(["ריק"]);
  });

  it("shows both ends of a number range", () => {
    const result = describeColumnFilter({
      filterType: "number",
      type: "inRange",
      filter: 3,
      filterTo: 7,
    });

    expect(result.clauses).toEqual(["בין 3 — 7"]);
  });

  it("joins a pair with או when either may hold", () => {
    const result = describeColumnFilter({
      filterType: "number",
      operator: "OR",
      conditions: [
        { filterType: "number", type: "lessThan", filter: 0 },
        { filterType: "number", type: "greaterThan", filter: 100 },
      ],
    });

    expect(result).toEqual({
      clauses: ["קטן מ 0", "גדול מ 100"],
      join: "או",
    });
  });

  it("drops a condition nothing was chosen for", () => {
    const result = describeColumnFilter({
      filterType: "text",
      operator: "AND",
      conditions: [
        { filterType: "text", type: "equals", filter: "" },
        { filterType: "text", type: "empty" },
      ],
    });

    expect(result).toEqual({ clauses: ["שווה ל (ריק)"], join: "וגם" });
  });
});
