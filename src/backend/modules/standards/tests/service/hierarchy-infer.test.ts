import { describe, expect, it } from "vitest";

import type { HierarchyEdge, TableTree } from "../../service/hierarchy";
import {
  isHierarchyField,
  targetTableOfTopValue,
} from "../../service/hierarchy-infer";

/** A code of `fieldKey`, under [parent field, parent code] when given. */
function edge(
  fieldKey: string,
  code: string,
  [parentFieldKey, parentCode]: [string, string] = ["", ""],
): HierarchyEdge {
  return { fieldKey, code, parentFieldKey, parentCode, sortOrder: 0 };
}

// buildings: a → b → c. A free-text status sits outside the hierarchy.
const buildings: TableTree = {
  tableId: "buildings",
  fields: [
    { fieldKey: "a", parentFieldKey: null },
    { fieldKey: "b", parentFieldKey: "a" },
    { fieldKey: "c", parentFieldKey: "b" },
    { fieldKey: "status", parentFieldKey: null },
  ],
  edges: [
    edge("a", "PUBLIC"),
    edge("b", "EDUCATION", ["a", "PUBLIC"]),
    edge("c", "SCHOOL", ["b", "EDUCATION"]),
  ],
};
// green areas: x → y, their own fields.
const greenAreas: TableTree = {
  tableId: "green_areas",
  fields: [
    { fieldKey: "x", parentFieldKey: null },
    { fieldKey: "y", parentFieldKey: "x" },
  ],
  edges: [edge("x", "PARK"), edge("y", "LAWN", ["x", "PARK"])],
};
const trees = [buildings, greenAreas];

describe("targetTableOfTopValue", () => {
  it("names the table the top value of the hierarchy belongs to", () => {
    expect(
      targetTableOfTopValue({
        trees,
        values: { a: "PUBLIC", b: "EDUCATION", c: "SCHOOL" },
      }),
    ).toBe("buildings");
    expect(targetTableOfTopValue({ trees, values: { x: "PARK" } })).toBe(
      "green_areas",
    );
  });

  it("names none while the top field is still empty", () => {
    expect(
      targetTableOfTopValue({ trees, values: { b: "EDUCATION", c: "SCHOOL" } }),
    ).toBeNull();
  });

  it("names none for a top value no table lists", () => {
    expect(targetTableOfTopValue({ trees, values: { a: "NOPE" } })).toBeNull();
  });

  it("names none when two tables share the top field and its value", () => {
    const twin: TableTree = { ...buildings, tableId: "twin" };
    expect(
      targetTableOfTopValue({
        trees: [buildings, twin],
        values: { a: "PUBLIC" },
      }),
    ).toBeNull();
  });

  it("names none when the row fills the top of two tables", () => {
    expect(
      targetTableOfTopValue({ trees, values: { a: "PUBLIC", x: "PARK" } }),
    ).toBeNull();
  });

  it("reads only the top field, not a field outside the hierarchy", () => {
    expect(
      targetTableOfTopValue({ trees, values: { status: "PUBLIC" } }),
    ).toBeNull();
  });
});

describe("isHierarchyField", () => {
  it("is true for a field with a parent or a child, false otherwise", () => {
    expect(isHierarchyField(trees, "a")).toBe(true);
    expect(isHierarchyField(trees, "y")).toBe(true);
    expect(isHierarchyField(trees, "status")).toBe(false);
  });
});
