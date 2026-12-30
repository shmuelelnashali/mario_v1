import { describe, expect, it } from "vitest";

import { movableFields, planMove } from "./reorder-fields";
import { makeTableField } from "../../../../../tests/msw/standard-fixtures";

const a = makeTableField({ id: "A", sort_order: 1 });
const b = makeTableField({ id: "B", sort_order: 2, row_version: 5 });
const c = makeTableField({ id: "C", sort_order: 3 });

describe("movableFields", () => {
  it("keeps only the table's non-identity fields in display order", () => {
    const result = movableFields(
      [
        c,
        makeTableField({ id: "ID", is_id: true, sort_order: -1 }),
        makeTableField({ id: "OTHER", catalog_table_id: "CTB-2" }),
        a,
        b,
      ],
      "CTB-TEST-1",
    );
    expect(result.map((field) => field.id)).toEqual(["A", "B", "C"]);
  });
});

describe("planMove", () => {
  it("swaps two adjacent fields and patches only those two", () => {
    expect(
      planMove({ ordered: [a, b, c], fieldId: "B", direction: "up" }),
    ).toEqual([
      { fieldId: "B", rowVersion: 5, sortOrder: 1 },
      { fieldId: "A", rowVersion: 1, sortOrder: 2 },
    ]);
    expect(
      planMove({ ordered: [a, b, c], fieldId: "B", direction: "down" }),
    ).toEqual([
      { fieldId: "C", rowVersion: 1, sortOrder: 2 },
      { fieldId: "B", rowVersion: 5, sortOrder: 3 },
    ]);
  });

  it("does nothing at either end or for an unknown field", () => {
    expect(
      planMove({ ordered: [a, b], fieldId: "A", direction: "up" }),
    ).toEqual([]);
    expect(
      planMove({ ordered: [a, b], fieldId: "B", direction: "down" }),
    ).toEqual([]);
    expect(
      planMove({ ordered: [a, b], fieldId: "X", direction: "up" }),
    ).toEqual([]);
  });

  it("renumbers when sort orders were duplicated (API default 0)", () => {
    const x = makeTableField({ id: "X", sort_order: 0 });
    const y = makeTableField({ id: "Y", sort_order: 0 });
    const z = makeTableField({ id: "Z", sort_order: 0 });
    const plan = planMove({
      ordered: [x, y, z],
      fieldId: "Z",
      direction: "up",
    });
    expect(plan.map((step) => [step.fieldId, step.sortOrder])).toEqual([
      ["X", 1],
      ["Z", 2],
      ["Y", 3],
    ]);
  });
});
