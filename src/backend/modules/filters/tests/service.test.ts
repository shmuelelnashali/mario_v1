import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import type { FilterModel } from "@/core/query";

import {
  compileDatasetFilter,
  filterColumnsFor,
  filterIdFor,
  type DatasetColumns,
} from "../service";

const columns: DatasetColumns = {
  raw: [
    { name: "mario_id", kind: "text", isTextType: true },
    { name: "city", kind: "text", isTextType: true },
    { name: "population", kind: "number", isTextType: false },
  ],
  enrichment: [
    { name: "mario_id", kind: "text", isTextType: true },
    { name: "city", kind: "text", isTextType: true },
    { name: "score", kind: "number", isTextType: false },
  ],
};

const dialect = new PgDialect();

describe("filterIdFor", () => {
  it("keeps the plain name for raw columns", () => {
    expect(filterIdFor(columns, "raw", "city")).toBe("city");
  });

  it("prefixes a work column that shadows a raw one", () => {
    expect(filterIdFor(columns, "enrichment", "city")).toBe("work:city");
  });

  it("keeps the plain name for a work-only column", () => {
    expect(filterIdFor(columns, "enrichment", "score")).toBe("score");
  });

  it("never prefixes the shared mario_id", () => {
    expect(filterIdFor(columns, "enrichment", "mario_id")).toBe("mario_id");
  });
});

describe("filterColumnsFor", () => {
  it("names every column of both sides under its filter id", () => {
    expect(Object.keys(filterColumnsFor(columns)).sort()).toEqual([
      "city",
      "mario_id",
      "population",
      "score",
      "work:city",
    ]);
  });

  it("carries each column's kind", () => {
    const allowed = filterColumnsFor(columns);
    expect(allowed["population"]?.kind).toBe("number");
    expect(allowed["work:city"]?.kind).toBe("text");
  });
});

describe("compileDatasetFilter", () => {
  it("means no filter for an empty model", () => {
    expect(compileDatasetFilter(columns, {})).toBeUndefined();
  });

  it("compiles a known column to a parameterized condition", () => {
    const model: FilterModel = {
      city: { filterType: "text", type: "equals", filter: "north" },
    };
    const condition = compileDatasetFilter(columns, model);
    if (!condition) throw new Error("expected a condition");
    const query = dialect.sqlToQuery(condition);
    expect(query.params).toContain("north");
    expect(query.sql).not.toContain("north");
  });

  it("rejects a column the Dataset does not have", () => {
    const model: FilterModel = {
      missing: { filterType: "text", type: "equals", filter: "x" },
    };
    expect(() => compileDatasetFilter(columns, model)).toThrow(
      "Unknown filter column",
    );
  });
});
