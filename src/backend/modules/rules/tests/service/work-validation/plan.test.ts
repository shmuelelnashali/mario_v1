import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  compilePlan,
  evaluateRow,
  geometryValues,
  type DuplicateLookup,
} from "../../../service/work-validation/evaluate";

const noDuplicates: DuplicateLookup = () => 1;

function field(table_key: string, field_key: string, extra = {}) {
  return {
    table_key,
    field_key,
    physical_name: field_key,
    data_type: "text",
    type_params: {},
    fill_mode: "manual",
    is_id: false,
    sort_order: 0,
    parent_field_key: null,
    depth: 0,
    ...extra,
  };
}

function required(table_key: string, field_key: string) {
  return {
    table_key,
    field_key,
    action: "check",
    rule_id: "RUL-REQ",
    source_kind: null,
    severity: "error",
    params: {},
    conditions: [],
    rank: 0,
    write_mode: null,
    is_active: true,
  };
}

const lineRoute = {
  table_key: "roads",
  name: "קווים",
  conditions: [{ on: "raw:shape", op: "equals" as const, value: "line" }],
  rank: 0,
  is_active: true,
};

/**
 * buildings: name (required), floors (required, a number), bld_id (id).
 * roads: name (optional), width (required), road_id (id).
 */
const snapshot = {
  tables: [
    { table_id: "CTB-BLD", table_key: "buildings", name: "מבנים" },
    { table_id: "CTB-RD", table_key: "roads", name: "כבישים" },
  ],
  fields: [
    field("buildings", "name"),
    field("buildings", "floors", { data_type: "short" }),
    field("buildings", "bld_id", { is_id: true }),
    field("buildings", "outline", { data_type: "wkt" }),
    field("roads", "name"),
    field("roads", "width"),
    field("roads", "road_id", { is_id: true }),
  ],
  rules: [
    {
      id: "RUL-REQ",
      name: "required",
      description: null,
      action: "check",
      type: "required",
      transform_key: null,
      default_params: {},
      applicable_types: [],
    },
  ],
  field_rules: [
    required("buildings", "name"),
    required("buildings", "floors"),
    required("roads", "width"),
  ],
  table_routes: [lineRoute],
};

function failed(
  target_table_id: string | null,
  fields: Record<string, string | null>,
  raw: Record<string, string | null> = {},
) {
  const issues = evaluateRow({
    plan: compilePlan(snapshot),
    row: { target_table_id, fields, raw },
    duplicates: noDuplicates,
  });
  return issues?.map((issue) => `${issue.reason}:${issue.field}`).sort();
}

describe("a row with no table yet, checked against each table on its own", () => {
  it("marks a field that fails in the only table that has it", () => {
    expect(failed(null, { name: "x", floors: "", width: "" })).toEqual([
      "empty:floors",
      "empty:width",
    ]);
  });

  it("does not mark a field that passes in another table that has it", () => {
    // "name" is required in buildings only: the row may still go to roads.
    expect(failed(null, { name: "", floors: "2", width: "5" })).toEqual([]);
  });

  it("marks a field that fails in every table that has it", () => {
    const both = {
      ...snapshot,
      field_rules: [...snapshot.field_rules, required("roads", "name")],
    };
    const issues = evaluateRow({
      plan: compilePlan(both),
      row: {
        target_table_id: null,
        fields: { name: "", floors: "2", width: "5" },
      },
      duplicates: noDuplicates,
    });
    // One issue for the cell, though both tables fail it.
    expect(issues).toEqual([
      expect.objectContaining({ field: "name", reason: "empty" }),
    ]);
  });

  it("gets no system checks: its type is not known yet", () => {
    expect(failed(null, { name: "x", floors: "many", width: "5" })).toEqual([]);
  });
});

describe("an assigned row", () => {
  it("gets the system checks of its own table", () => {
    expect(
      failed("CTB-BLD", { name: "x", floors: "many", bld_id: "B-1" }),
    ).toEqual(["bad_type:floors"]);
  });

  it("is warned when a route on a raw column points to another table", () => {
    const issues = evaluateRow({
      plan: compilePlan(snapshot),
      row: {
        target_table_id: "CTB-BLD",
        fields: { name: "x", floors: "2" },
        raw: { shape: "line" },
      },
      duplicates: noDuplicates,
    });
    expect(issues).toEqual([
      expect.objectContaining({
        field: "target_table_id",
        severity: "warning",
        reason: "route_mismatch",
        limit: "כבישים",
        value: "קווים",
      }),
    ]);
  });

  it("is not warned when the route agrees or does not match", () => {
    expect(failed("CTB-RD", { width: "5" }, { shape: "line" })).toEqual([]);
    expect(
      failed("CTB-BLD", { name: "x", floors: "2" }, { shape: "polygon" }),
    ).toEqual([]);
  });
});

describe("geometryValues", () => {
  it("collects the trimmed geometries of assigned rows, for PostGIS", () => {
    expect(
      geometryValues(compilePlan(snapshot), [
        { target_table_id: "CTB-BLD", fields: { outline: " POINT(1 2) " } },
        { target_table_id: "CTB-BLD", fields: { outline: "POINT(1 2)" } },
        { target_table_id: "CTB-RD", fields: { outline: "POINT(3 4)" } },
        { target_table_id: null, fields: { outline: "POINT(5 6)" } },
      ]),
    ).toEqual(["POINT(1 2)"]);
  });
});

describe("compilePlan", () => {
  it("leaves out a route to a table whose id field the Dataset lacks", () => {
    expect(compilePlan(snapshot, ["name", "road_id"]).routes).toHaveLength(1);
    expect(compilePlan(snapshot, ["name", "bld_id"]).routes).toEqual([]);
  });

  it("skips inactive routes and keeps the rank order", () => {
    const plan = compilePlan({
      ...snapshot,
      table_routes: [
        { ...lineRoute, rank: 2, name: "second" },
        {
          table_key: "buildings",
          name: "first",
          conditions: [],
          rank: 1,
          is_active: true,
        },
        { ...lineRoute, rank: 0, is_active: false },
      ],
    });
    expect(plan.routes.map((route) => route.routeName)).toEqual([
      "first",
      "second",
    ]);
  });
});
