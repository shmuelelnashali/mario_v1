import { beforeAll, describe, expect, it } from "vitest";

import { ValidationError } from "@/core/errors";
import { loadWorkDatabaseUrl } from "@/core/config";
import { getOrCreatePool } from "@/core/db/pool";
import {
  compileConditionsToSql,
  evaluateConditions,
} from "@/modules/catalog/public";
import { assertCheckFitsField } from "@/modules/rules/service/link-checks";

describe("rule type matching and conditions on PG", () => {
  let workPool: ReturnType<typeof getOrCreatePool>;

  beforeAll(() => {
    workPool = getOrCreatePool("workPool", loadWorkDatabaseUrl());
  });

  it("rejects a check rule whose applicable_types lack the field type", () => {
    expect(() =>
      assertCheckFitsField(
        { applicable_types: ["short", "long", "double"] },
        { data_type: "guid" },
      ),
    ).toThrow(ValidationError);
  });

  it("matches conditions TS evaluate with SQL on PG", async () => {
    const conditions = [
      { on: "a", op: "equals" as const, value: " Road ", grp: 0 },
      { on: "b", op: "one_of" as const, value: "x | y", grp: 0 },
    ];
    expect(evaluateConditions({ a: "road", b: "Y" }, conditions)).toBe(true);
    const compiled = compileConditionsToSql(conditions, (on) => `r.${on}`);
    const result = await workPool.query(
      `select (${compiled.sql}) as ok from (select 'road' as a, 'Y' as b) r`,
      compiled.params,
    );
    expect(result.rows[0]?.ok).toBe(true);
  });

  it.each([
    { op: "gt", bound: "3", value: "5", expected: true },
    { op: "gt", bound: "9", value: "10", expected: true },
    { op: "lte", bound: "3", value: "3", expected: true },
    { op: "lt", bound: "5", value: "abc", expected: false },
    { op: "lt", bound: "5", value: "", expected: false },
    { op: "between", bound: "4|12", value: "12", expected: true },
    { op: "between", bound: "4|12", value: "13", expected: false },
    { op: "gt", bound: "2024-01-01", value: "2024-05-01", expected: true },
    {
      op: "lt",
      bound: "2024-01-01T10:00",
      value: "2024-01-01 09:00",
      expected: true,
    },
    {
      op: "between",
      bound: "2024-01-01|2024-12-31",
      value: "2025-01-01",
      expected: false,
    },
    { op: "gt", bound: "2024-01-01", value: "7", expected: false },
    // Not dates: NULL in SQL, never a cast error.
    { op: "gt", bound: "2024-01-01", value: "2024-02-30", expected: false },
    { op: "gt", bound: "2024-01-01", value: "2024-13-01", expected: false },
    {
      op: "gt",
      bound: "2024-01-01",
      value: "2024-05-01T25:00",
      expected: false,
    },
    { op: "gt", bound: "2024-01-01", value: "2024-05-01Z", expected: false },
    { op: "gt", bound: "2024-01-01", value: "2024-02-29", expected: true },
  ] as const)(
    "orders like TS on PG: $op $bound for $value ($expected)",
    async ({ op, bound, value, expected }) => {
      const conditions = [{ on: "x", op, value: bound }];
      expect(evaluateConditions({ x: value }, conditions)).toBe(expected);
      const compiled = compileConditionsToSql(conditions, (on) => `r.${on}`);
      // The row's value goes in as the last param, after the bounds.
      const valueParam = `$${String(compiled.params.length + 1)}`;
      const result = await workPool.query(
        `select (${compiled.sql}) as ok from (select ${valueParam}::text as x) r`,
        [...compiled.params, value],
      );
      expect(result.rows[0]?.ok).toBe(expected);
    },
  );
});
