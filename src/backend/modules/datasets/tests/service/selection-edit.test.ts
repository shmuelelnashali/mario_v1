import { describe, expect, it } from "vitest";

import type { WorkGroup } from "@/core/physical";
import type { TableTree } from "@/modules/standards/public";

import {
  hierarchyChainKeys,
  planSelectionEdit,
} from "../../service/selection-edit";

// buildings: a → b → c (three list levels), plus a free-text name.
const buildings: TableTree = {
  tableId: "CTB-B",
  fields: [
    { fieldKey: "a", parentFieldKey: null },
    { fieldKey: "b", parentFieldKey: "a" },
    { fieldKey: "c", parentFieldKey: "b" },
    { fieldKey: "name", parentFieldKey: null },
  ],
  edges: [
    {
      fieldKey: "a",
      code: "A1",
      parentFieldKey: "",
      parentCode: "",
      sortOrder: 0,
    },
    {
      fieldKey: "a",
      code: "A2",
      parentFieldKey: "",
      parentCode: "",
      sortOrder: 1,
    },
    {
      fieldKey: "b",
      code: "B1",
      parentFieldKey: "a",
      parentCode: "A1",
      sortOrder: 0,
    },
    {
      fieldKey: "b",
      code: "B2",
      parentFieldKey: "a",
      parentCode: "A2",
      sortOrder: 1,
    },
    {
      fieldKey: "c",
      code: "C1",
      parentFieldKey: "b",
      parentCode: "B1",
      sortOrder: 0,
    },
  ],
};

const ctx = { trees: [buildings], fieldMetas: [] };

const group = (
  fields: Record<string, string | null>,
  targetTableId: string | null = "CTB-B",
): WorkGroup => ({ targetTableId, fields });

describe("hierarchyChainKeys", () => {
  it("returns a middle level's parent and child", () => {
    expect(hierarchyChainKeys([buildings], "b").sort()).toEqual(["a", "c"]);
  });

  it("returns every level below the root", () => {
    expect(hierarchyChainKeys([buildings], "a").sort()).toEqual(["b", "c"]);
  });

  it("returns nothing for a field outside the hierarchy", () => {
    expect(hierarchyChainKeys([buildings], "name")).toEqual([]);
  });

  it("stops on a cycle instead of looping", () => {
    const cyclic: TableTree = {
      tableId: "CTB-X",
      fields: [
        { fieldKey: "p", parentFieldKey: "q" },
        { fieldKey: "q", parentFieldKey: "p" },
      ],
      edges: [],
    };

    expect(hierarchyChainKeys([cyclic], "p")).toEqual(["q"]);
  });
});

describe("planSelectionEdit", () => {
  it("writes only the edited field outside the hierarchy", () => {
    const [plan] = planSelectionEdit({
      ctx,
      fieldKey: "name",
      value: "North",
      matchKeys: [],
      groups: [group({})],
    });

    expect(plan?.patch).toEqual({ name: "North" });
  });

  it("fills the parents a lowest-level value implies", () => {
    const [plan] = planSelectionEdit({
      ctx,
      fieldKey: "c",
      value: "C1",
      matchKeys: ["a", "b"],
      groups: [group({ a: null, b: null })],
    });

    expect(plan?.patch).toEqual({ c: "C1", a: "A1", b: "B1" });
  });

  it("clears children the new parent no longer allows, per group", () => {
    const plans = planSelectionEdit({
      ctx,
      fieldKey: "a",
      value: "A2",
      matchKeys: ["b", "c"],
      groups: [group({ b: "B1", c: "C1" }), group({ b: "B2", c: null })],
    });

    expect(plans.map((plan) => plan.patch)).toEqual([
      { a: "A2", b: null, c: null },
      { a: "A2" },
    ]);
  });

  it("clears the field when the value is null", () => {
    const [plan] = planSelectionEdit({
      ctx,
      fieldKey: "name",
      value: null,
      matchKeys: [],
      groups: [group({})],
    });

    expect(plan?.patch).toEqual({ name: null });
  });

  it("rejects a value the row's table types differently", () => {
    const typed = {
      trees: [buildings],
      fieldMetas: [
        {
          tableId: "CTB-B",
          fieldKey: "name",
          dataType: "short" as const,
          typeParams: {},
          isId: false,
        },
      ],
    };

    expect(() =>
      planSelectionEdit({
        ctx: typed,
        fieldKey: "name",
        value: "not a number",
        matchKeys: [],
        groups: [group({})],
      }),
    ).toThrow("Value does not match field type");
  });
});
