import { PgDialect, integer, pgTable, text } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { ValidationError } from "../errors";
import { compileFilterModel } from "./compile-filter-model";
import type { FilterColumns } from "./compile-filter-model";
import type { FilterModel } from "./filter-model";

const rows = pgTable("rows", {
  city: text("city"),
  area: integer("area"),
});

const columns: FilterColumns = {
  city: { column: rows.city, kind: "text" },
  area: { column: rows.area, kind: "number" },
};

const dialect = new PgDialect();

function render(model: FilterModel) {
  const where = compileFilterModel(model, columns);
  if (!where) {
    return null;
  }
  const { sql, params } = dialect.sqlToQuery(where);
  return { sql, params };
}

describe("compileFilterModel", () => {
  it("returns no clause for an empty model", () => {
    expect(render({})).toBeNull();
  });

  const negated = `("rows"."city" is null or not "rows"."city" ilike $1)`;

  it.each([
    {
      type: "equals",
      filter: "north",
      sql: `"rows"."city" ilike $1`,
      param: "north",
    },
    {
      type: "contains",
      filter: "nor",
      sql: `"rows"."city" ilike $1`,
      param: "%nor%",
    },
    {
      type: "startsWith",
      filter: "no",
      sql: `"rows"."city" ilike $1`,
      param: "no%",
    },
    {
      type: "endsWith",
      filter: "th",
      sql: `"rows"."city" ilike $1`,
      param: "%th",
    },
    { type: "notContains", filter: "x", sql: negated, param: "%x%" },
    { type: "notEqual", filter: "x", sql: negated, param: "x" },
  ] as const)(
    "compiles text $type as a bound ilike",
    ({ type, filter, sql, param }) => {
      expect(render({ city: { filterType: "text", type, filter } })).toEqual({
        sql,
        params: [param],
      });
    },
  );

  it("escapes LIKE wildcards in the user's text", () => {
    expect(
      render({
        city: { filterType: "text", type: "contains", filter: "5%_\\" },
      })?.params,
    ).toEqual(["%5\\%\\_\\\\%"]);
  });

  it("treats null and empty strings as blank text", () => {
    expect(render({ city: { filterType: "text", type: "blank" } })?.sql).toBe(
      `("rows"."city" is null or "rows"."city" = $1)`,
    );
    expect(
      render({ city: { filterType: "text", type: "notBlank" } })?.sql,
    ).toBe(`not ("rows"."city" is null or "rows"."city" = $1)`);
  });

  it.each([
    ["equals", `"rows"."area" = $1`],
    ["lessThan", `"rows"."area" < $1`],
    ["lessThanOrEqual", `"rows"."area" <= $1`],
    ["greaterThan", `"rows"."area" > $1`],
    ["greaterThanOrEqual", `"rows"."area" >= $1`],
    ["notEqual", `("rows"."area" is null or "rows"."area" <> $1)`],
  ] as const)("compiles number %s", (type, sql) => {
    expect(
      render({ area: { filterType: "number", type, filter: 10 } }),
    ).toEqual({ sql, params: [10] });
  });

  it("compiles inRange as exclusive on both ends", () => {
    expect(
      render({
        area: { filterType: "number", type: "inRange", filter: 1, filterTo: 9 },
      }),
    ).toEqual({
      sql: `("rows"."area" > $1 and "rows"."area" < $2)`,
      params: [1, 9],
    });
  });

  it("compiles number blank / notBlank as null checks", () => {
    expect(render({ area: { filterType: "number", type: "blank" } })?.sql).toBe(
      `"rows"."area" is null`,
    );
    expect(
      render({ area: { filterType: "number", type: "notBlank" } })?.sql,
    ).toBe(`"rows"."area" is not null`);
  });

  it("treats a missing operation as no filter", () => {
    expect(render({ city: { filterType: "text" } })).toBeNull();
    expect(render({ area: { filterType: "number" } })).toBeNull();
  });

  it("joins combined conditions with AND / OR", () => {
    const conditions = [
      { filterType: "text", type: "startsWith", filter: "n" },
      { filterType: "text", type: "endsWith", filter: "h" },
    ] as const;
    expect(
      render({
        city: {
          filterType: "text",
          operator: "OR",
          conditions: [...conditions],
        },
      })?.sql,
    ).toBe(`("rows"."city" ilike $1 or "rows"."city" ilike $2)`);
    expect(
      render({
        city: {
          filterType: "text",
          operator: "AND",
          conditions: [...conditions],
        },
      })?.sql,
    ).toBe(`("rows"."city" ilike $1 and "rows"."city" ilike $2)`);
  });

  it("drops an OR whose branch matches everything", () => {
    expect(
      render({
        city: {
          filterType: "text",
          operator: "OR",
          conditions: [
            { filterType: "text", type: "contains", filter: "n" },
            { filterType: "text", type: "empty" },
          ],
        },
      }),
    ).toBeNull();
  });

  it("ANDs filters across columns", () => {
    expect(
      render({
        city: { filterType: "text", type: "equals", filter: "north" },
        area: { filterType: "number", type: "lessThan", filter: 5 },
      }),
    ).toEqual({
      sql: `("rows"."city" ilike $1 and "rows"."area" < $2)`,
      params: ["north", 5],
    });
  });

  it("rejects a column outside the allow-list", () => {
    expect(() =>
      render({ password: { filterType: "text", type: "equals", filter: "x" } }),
    ).toThrow(ValidationError);
  });

  it("rejects a filter type that does not match the column", () => {
    expect(() =>
      render({ area: { filterType: "text", type: "equals", filter: "x" } }),
    ).toThrow(ValidationError);
  });
});
