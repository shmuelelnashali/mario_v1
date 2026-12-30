import { sql } from "drizzle-orm";
import { PgDialect, pgTable, text } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { ValidationError } from "../errors";
import type { FilterColumns } from "./compile-filter-model";
import { compileSelection } from "./compile-selection";
import type { FilterModel, SelectionRound } from "./filter-model";

const rows = pgTable("rows", {
  marioId: text("mario_id"),
  city: text("city"),
});

const columns: FilterColumns = {
  city: { column: rows.city, kind: "text" },
};

const rowId = sql`${rows.marioId}`;
const dialect = new PgDialect();

function render(rounds: SelectionRound[]) {
  return dialect.sqlToQuery(compileSelection(rounds, { columns, rowId }));
}

const north: FilterModel = {
  city: { filterType: "text", type: "equals", filter: "north" },
};

describe("compileSelection", () => {
  it("selects nothing for an empty log, never everything", () => {
    expect(render([])).toEqual({ sql: "false", params: [] });
  });

  it("selects nothing when the log starts with a sub", () => {
    expect(render([{ op: "sub", filter_model: north }]).sql).toBe("false");
  });

  it("selects every row for an add with no filter", () => {
    expect(render([{ op: "add", filter_model: {} }]).sql).toBe("true");
  });

  it("leaves an add round bare, so its condition can use an index", () => {
    const { sql: text, params } = render([{ op: "add", filter_model: north }]);
    expect(text).toBe(`("rows"."city" ilike $1)`);
    expect(params).toEqual(["north"]);
  });

  it("makes a sub filter round a real boolean, so it keeps rows it does not cover", () => {
    const { sql: text } = render([
      { op: "add", filter_model: {} },
      { op: "sub", filter_model: north },
    ]);
    expect(text).toBe(
      `(true and not coalesce(("rows"."city" ilike $1), false))`,
    );
  });

  it("passes ticked ids as one array parameter", () => {
    const { sql: text, params } = render([{ op: "add", ids: ["a", "b", "c"] }]);
    expect(text).toBe(`("rows"."mario_id" = ANY($1))`);
    expect(params).toEqual([["a", "b", "c"]]);
  });

  it("treats an empty id round as no rows", () => {
    expect(render([{ op: "add", ids: [] }]).sql).toBe("false");
  });

  it("folds rounds in order: add is OR, sub is AND NOT", () => {
    const { sql: text } = render([
      { op: "add", filter_model: north },
      { op: "sub", ids: ["x"] },
      { op: "add", ids: ["x"] },
    ]);
    expect(text).toBe(
      `((("rows"."city" ilike $1) and not ("rows"."mario_id" = ANY($2))) or ("rows"."mario_id" = ANY($3)))`,
    );
  });

  it("rejects a round over a column that cannot be filtered", () => {
    expect(() =>
      render([
        {
          op: "add",
          filter_model: {
            secret: { filterType: "text", type: "equals", filter: "x" },
          },
        },
      ]),
    ).toThrow(ValidationError);
  });
});

describe("compileSelection with a drawn area", () => {
  const areaSql = (areaId: string) => sql`in_area(${areaId})`;

  function renderWithArea(rounds: SelectionRound[]) {
    return dialect.sqlToQuery(
      compileSelection(rounds, { columns, rowId, areaSql }),
    );
  }

  it("selects only the rows in the area for an add with no column filter", () => {
    const { sql: text, params } = renderWithArea([
      { op: "add", filter_model: {}, area_id: "ARA-1" },
    ]);
    expect(text).toBe("(in_area($1))");
    expect(params).toEqual(["ARA-1"]);
  });

  it("requires both the column filter and the area when a round has both", () => {
    const { sql: text, params } = renderWithArea([
      { op: "add", filter_model: north, area_id: "ARA-1" },
    ]);
    expect(text).toBe(`(("rows"."city" ilike $1) and (in_area($2)))`);
    expect(params).toEqual(["north", "ARA-1"]);
  });

  it("ignores a null area_id, as a round pressed with no area drawn", () => {
    expect(
      renderWithArea([{ op: "add", filter_model: {}, area_id: null }]).sql,
    ).toBe("true");
  });

  it("refuses an area round when the caller gave no way to read areas", () => {
    expect(() =>
      render([{ op: "add", filter_model: {}, area_id: "ARA-1" }]),
    ).toThrow("a round has an area but no areaSql");
  });
});
