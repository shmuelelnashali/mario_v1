import { describe, expect, it } from "vitest";

import type { TableTree } from "@/modules/standards/public";

import {
  buildFillPlan,
  isValueAllowedForRow,
} from "../../../service/runs/fill-allowed";

const edge = (
  fieldKey: string,
  code: string,
  parent?: { fieldKey: string; code: string },
) => ({
  fieldKey,
  code,
  parentFieldKey: parent?.fieldKey ?? "",
  parentCode: parent?.code ?? "",
  sortOrder: 0,
});

// Table A: city is a root list. Table B: city sits under district.
const rootCity: TableTree = {
  tableId: "A",
  fields: [{ fieldKey: "city", parentFieldKey: null }],
  edges: [edge("city", "haifa")],
};
const cityUnderDistrict: TableTree = {
  tableId: "B",
  fields: [
    { fieldKey: "district", parentFieldKey: null },
    { fieldKey: "city", parentFieldKey: "district" },
  ],
  edges: [
    edge("district", "south"),
    edge("city", "tiberias", { fieldKey: "district", code: "south" }),
  ],
};

function allowed(value: string, row: Record<string, string>) {
  return isValueAllowedForRow({
    work: { target_table_id: null },
    value,
    fieldKey: "city",
    plan: buildFillPlan([rootCity, cityUnderDistrict]),
    row,
  });
}

describe("isValueAllowedForRow on an unassigned row", () => {
  it("allows a value whose parent matches in a table that is not the first", () => {
    expect(allowed("tiberias", { district: "south" })).toBe(true);
  });

  it("rejects a value whose parent in that table does not match", () => {
    // tiberias is a city of south only; the old code never looked at the parent
    // of a table other than the first, so it let this through.
    expect(allowed("tiberias", { district: "north" })).toBe(false);
  });

  it("still allows a value of a table where the field has no parent", () => {
    expect(allowed("haifa", {})).toBe(true);
  });

  it("rejects a value no table allows", () => {
    expect(allowed("mars", { district: "south" })).toBe(false);
  });
});
