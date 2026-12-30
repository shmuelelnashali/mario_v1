import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { storedConditionOf } from "./stored-condition";

describe("storedConditionOf", () => {
  it("reads each value from the jsonb parameter instead of splicing it", () => {
    const condition = sql`"r"."city" ILIKE ${"O'Hare%"} AND "r"."floors" > ${3}`;

    const stored = storedConditionOf(condition);

    expect(stored).toEqual({
      sql: `"r"."city" ILIKE ($6->>0) AND "r"."floors" > (($6->>1)::numeric)`,
      params: ["O'Hare%", 3],
    });
  });

  it("binds to the parameter it is given", () => {
    const stored = storedConditionOf(sql`"r"."id" = ${"x"}`, "$2");

    expect(stored.sql).toBe(`"r"."id" = ($2->>0)`);
  });

  it("reads a list of text as a text array", () => {
    const condition = sql`"e"."row_id" = ANY(${sql.param(["a", "b"])})`;

    const stored = storedConditionOf(condition, "$7");

    expect(stored).toEqual({
      sql: `"e"."row_id" = ANY((ARRAY(SELECT jsonb_array_elements_text($7->0))))`,
      params: [["a", "b"]],
    });
  });

  it("keeps a condition with no values as it is", () => {
    const stored = storedConditionOf(sql`"r"."geom" IS NOT NULL`);

    expect(stored).toEqual({ sql: `"r"."geom" IS NOT NULL`, params: [] });
  });

  it("refuses a value the tile function could not type", () => {
    expect(() => storedConditionOf(sql`"r"."a" = ${true}`)).toThrow(
      "unsupported value",
    );
    expect(() =>
      storedConditionOf(sql`"r"."a" = ANY(${sql.param([1, 2])})`),
    ).toThrow("unsupported value");
  });

  it("refuses a number that has no SQL literal", () => {
    expect(() =>
      storedConditionOf(sql`"r"."a" > ${Number.POSITIVE_INFINITY}`),
    ).toThrow("non-finite");
  });
});
