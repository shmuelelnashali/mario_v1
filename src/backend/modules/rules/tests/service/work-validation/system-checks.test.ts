import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { TableTree } from "@/modules/standards/public";

import {
  systemChecks,
  type TableFieldInfo,
} from "../../../service/work-validation/system-checks";

function field(
  fieldKey: string,
  dataType: string,
  more: Partial<TableFieldInfo> = {},
): TableFieldInfo {
  return { fieldKey, dataType, typeParams: {}, isId: false, ...more };
}

const tableFields = [
  field("qty", "short", { typeParams: { min: 0, max: 100 } }),
  field("when", "date"),
  field("geom", "wkt", { typeParams: { geometry_type: "any" } }),
  field("district", "text"),
  field("city", "text"),
  field("source_id", "short", { isId: true }),
];

// north → haifa, south → tiberias
const tree: TableTree = {
  tableId: "CTB-1",
  fields: [
    { fieldKey: "district", parentFieldKey: null },
    { fieldKey: "city", parentFieldKey: "district" },
  ],
  edges: [
    {
      fieldKey: "district",
      code: "north",
      parentFieldKey: "",
      parentCode: "",
      sortOrder: 0,
    },
    {
      fieldKey: "district",
      code: "south",
      parentFieldKey: "",
      parentCode: "",
      sortOrder: 1,
    },
    {
      fieldKey: "city",
      code: "haifa",
      parentFieldKey: "district",
      parentCode: "north",
      sortOrder: 0,
    },
    {
      fieldKey: "city",
      code: "tiberias",
      parentFieldKey: "district",
      parentCode: "south",
      sortOrder: 1,
    },
  ],
};

function check(fields: Record<string, string | null>) {
  return systemChecks({ fields, tableFields, tree });
}

function summary(fields: Record<string, string | null>) {
  return check(fields).map((i) => `${i.reason}:${i.field}`);
}

describe("systemChecks", () => {
  it("passes a row whose values fit their types and lists", () => {
    expect(
      check({
        qty: "5",
        when: "2024-05-01",
        geom: "POINT(1 2)",
        district: "north",
        city: "haifa",
      }),
    ).toEqual([]);
  });

  it("ignores empty and missing values", () => {
    expect(check({ qty: "", when: null, district: "  " })).toEqual([]);
  });

  it("flags a value that does not fit its type, with the type as the limit", () => {
    expect(check({ qty: "abc" })).toEqual([
      {
        field: "qty",
        check: "type",
        reason: "bad_type",
        severity: "error",
        value: "abc",
        limit: "short",
      },
    ]);
    expect(summary({ qty: "500" })).toEqual(["bad_type:qty"]);
    expect(summary({ when: "not-a-date" })).toEqual(["bad_type:when"]);
  });

  it("leaves an id field as it came", () => {
    expect(check({ source_id: "A-17" })).toEqual([]);
  });

  it("names a bad geometry apart from a bad value", () => {
    expect(summary({ geom: "not-a-geometry" })).toEqual(["bad_geometry:geom"]);
  });

  it("flags a geometry PostGIS rejects, though its WKT prefix is right", () => {
    const selfCrossing = "POLYGON((0 0, 1 1, 1 0, 0 1, 0 0))";
    expect(
      systemChecks({
        fields: { geom: ` ${selfCrossing} `, qty: "5" },
        tableFields,
        tree,
        badGeometries: new Set([selfCrossing]),
      }).map((i) => `${i.reason}:${i.field}`),
    ).toEqual(["bad_geometry:geom"]);
  });

  it("flags a value that is not in the field's list", () => {
    expect(check({ district: "mars" })).toEqual([
      {
        field: "district",
        check: "allowed",
        reason: "not_allowed",
        severity: "error",
        value: "mars",
      },
    ]);
  });

  it("flags a child whose parent does not match it, once", () => {
    expect(summary({ district: "north", city: "tiberias" })).toEqual([
      "not_allowed:city",
    ]);
  });

  it("reports the broken parent only, not the children below it", () => {
    expect(summary({ district: "mars", city: "haifa" })).toEqual([
      "not_allowed:district",
    ]);
  });

  it("skips the list check when the table has no tree", () => {
    expect(
      systemChecks({
        fields: { district: "mars" },
        tableFields,
        tree: undefined,
      }),
    ).toEqual([]);
  });
});
