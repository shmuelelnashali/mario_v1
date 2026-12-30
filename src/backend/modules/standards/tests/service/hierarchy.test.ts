import { describe, expect, it } from "vitest";

import { ValidationError } from "@/core/errors";

import {
  applyChange,
  applyChangeUnion,
  assertNoFieldCycle,
  optionsFor,
  optionsForUnion,
  optionsUnderAncestors,
  parentsOfValue,
  type HierarchyEdge,
  type FieldLink,
  type TableTree,
} from "../../service/hierarchy";

const chainFields: FieldLink[] = [
  { fieldKey: "category", parentFieldKey: null },
  { fieldKey: "essence", parentFieldKey: "category" },
  { fieldKey: "sub_essence", parentFieldKey: "essence" },
];

const chainEdges: HierarchyEdge[] = [
  {
    fieldKey: "category",
    code: "A",
    parentFieldKey: "",
    parentCode: "",
    sortOrder: 0,
  },
  {
    fieldKey: "category",
    code: "B",
    parentFieldKey: "",
    parentCode: "",
    sortOrder: 1,
  },
  {
    fieldKey: "essence",
    code: "A1",
    parentFieldKey: "category",
    parentCode: "A",
    sortOrder: 0,
  },
  {
    fieldKey: "essence",
    code: "B1",
    parentFieldKey: "category",
    parentCode: "B",
    sortOrder: 1,
  },
  {
    fieldKey: "sub_essence",
    code: "A1a",
    parentFieldKey: "essence",
    parentCode: "A1",
    sortOrder: 0,
  },
  {
    fieldKey: "sub_essence",
    code: "B1a",
    parentFieldKey: "essence",
    parentCode: "B1",
    sortOrder: 1,
  },
];

describe("optionsFor", () => {
  it("filters child options by parent code", () => {
    expect(optionsFor(chainEdges, "essence", "A")).toEqual(["A1"]);
    expect(optionsFor(chainEdges, "essence", "B")).toEqual(["B1"]);
  });

  it("returns all codes when parent empty", () => {
    expect(optionsFor(chainEdges, "essence")).toEqual(["A1", "B1"]);
  });
});

describe("optionsUnderAncestors", () => {
  const tree = { fields: chainFields, edges: chainEdges };

  it("narrows by the parent's value like optionsFor", () => {
    expect(
      optionsUnderAncestors({
        tree,
        fieldKey: "sub_essence",
        values: { essence: "B1", category: "A" },
      }),
    ).toEqual(["B1a"]);
  });

  it("narrows by the grandparent when the parent is empty", () => {
    expect(
      optionsUnderAncestors({
        tree,
        fieldKey: "sub_essence",
        values: { category: "A", essence: "" },
      }),
    ).toEqual(["A1a"]);
  });

  it("lists every code when no ancestor has a value", () => {
    expect(
      optionsUnderAncestors({ tree, fieldKey: "sub_essence", values: {} }),
    ).toEqual(["A1a", "B1a"]);
    expect(
      optionsUnderAncestors({ tree, fieldKey: "category", values: {} }),
    ).toEqual(["A", "B"]);
  });

  it("stops at a field cycle instead of looping", () => {
    const loop: FieldLink[] = [
      { fieldKey: "a", parentFieldKey: "b" },
      { fieldKey: "b", parentFieldKey: "a" },
    ];
    expect(
      optionsUnderAncestors({
        tree: { fields: loop, edges: [] },
        fieldKey: "a",
        values: {},
      }),
    ).toEqual([]);
  });

  it("narrows union options by the grandparent too", () => {
    const union = optionsForUnion("sub_essence", { category: "B" }, [
      { tableId: "T1", ...tree },
    ]);
    expect(union.map((option) => option.code)).toEqual(["B1a"]);
  });
});

describe("applyChange (L4–L5)", () => {
  it("fills ancestors when choosing a leaf", () => {
    const result = applyChange({
      edges: chainEdges,
      fields: chainFields,
      fieldKey: "sub_essence",
      code: "A1a",
      current: {},
    });
    expect(result.values).toMatchObject({
      sub_essence: "A1a",
      essence: "A1",
      category: "A",
    });
    expect(result.needsParent).toEqual([]);
  });

  it("clears descendants when parent changes", () => {
    const result = applyChange({
      edges: chainEdges,
      fields: chainFields,
      fieldKey: "category",
      code: "B",
      current: {
        category: "A",
        essence: "A1",
        sub_essence: "A1a",
      },
    });
    expect(result.values.category).toBe("B");
    expect(result.values.essence).toBe("");
    expect(result.values.sub_essence).toBe("");
  });

  it("lists needsParent when a value has multiple parents", () => {
    const edges: HierarchyEdge[] = [
      ...chainEdges,
      {
        fieldKey: "essence",
        code: "SHARED",
        parentFieldKey: "category",
        parentCode: "A",
        sortOrder: 2,
      },
      {
        fieldKey: "essence",
        code: "SHARED",
        parentFieldKey: "category",
        parentCode: "B",
        sortOrder: 3,
      },
    ];
    const result = applyChange({
      edges,
      fields: chainFields,
      fieldKey: "essence",
      code: "SHARED",
      current: {},
    });
    expect(result.values.essence).toBe("SHARED");
    expect(result.needsParent).toEqual(["category"]);
    expect(result.values.category).toBe("");
  });

  it("picks the father that fits the row's grandfather when a leaf has two fathers", () => {
    // A1a sits under A1 (category A) and under B1 (category B).
    const edges: HierarchyEdge[] = [
      ...chainEdges,
      {
        fieldKey: "sub_essence",
        code: "A1a",
        parentFieldKey: "essence",
        parentCode: "B1",
        sortOrder: 2,
      },
    ];
    const result = applyChange({
      edges,
      fields: chainFields,
      fieldKey: "sub_essence",
      code: "A1a",
      current: { category: "B" },
    });
    expect(result.values).toMatchObject({
      category: "B",
      essence: "B1",
      sub_essence: "A1a",
    });
    expect(result.needsParent).toEqual([]);
  });

  it("still asks for the father when the row has no grandfather to decide by", () => {
    const edges: HierarchyEdge[] = [
      ...chainEdges,
      {
        fieldKey: "sub_essence",
        code: "A1a",
        parentFieldKey: "essence",
        parentCode: "B1",
        sortOrder: 2,
      },
    ];
    const result = applyChange({
      edges,
      fields: chainFields,
      fieldKey: "sub_essence",
      code: "A1a",
      current: {},
    });
    expect(result.values.essence).toBe("");
    expect(result.needsParent).toEqual(["essence"]);
  });

  it("keeps floating child only meaningful when parent empty", () => {
    const edges: HierarchyEdge[] = [
      {
        fieldKey: "category",
        code: "A",
        parentFieldKey: "",
        parentCode: "",
        sortOrder: 0,
      },
      {
        fieldKey: "essence",
        code: "FLOAT",
        parentFieldKey: "",
        parentCode: "",
        sortOrder: 0,
      },
    ];
    const fields: FieldLink[] = [
      { fieldKey: "category", parentFieldKey: null },
      { fieldKey: "essence", parentFieldKey: "category" },
    ];
    expect(parentsOfValue(edges, "essence", "FLOAT")).toEqual([]);
    const afterParent = applyChange({
      edges,
      fields,
      fieldKey: "category",
      code: "A",
      current: { essence: "FLOAT" },
    });
    expect(afterParent.values.essence).toBe("");
  });
});

describe("six-level chain", () => {
  it("fills all six ancestors", () => {
    const keys = ["f0", "f1", "f2", "f3", "f4", "f5"];
    const fields: FieldLink[] = keys.map((fieldKey, i) => ({
      fieldKey,
      parentFieldKey: i === 0 ? null : (keys[i - 1] ?? null),
    }));
    const edges: HierarchyEdge[] = keys.flatMap((fieldKey, i) => {
      if (i === 0) {
        return [
          {
            fieldKey,
            code: "c0",
            parentFieldKey: "",
            parentCode: "",
            sortOrder: 0,
          },
        ];
      }
      return [
        {
          fieldKey,
          code: `c${i}`,
          parentFieldKey: keys[i - 1] ?? "",
          parentCode: `c${i - 1}`,
          sortOrder: 0,
        },
      ];
    });
    const result = applyChange({
      edges,
      fields,
      fieldKey: "f5",
      code: "c5",
      current: {},
    });
    expect(result.values).toEqual({
      f5: "c5",
      f4: "c4",
      f3: "c3",
      f2: "c2",
      f1: "c1",
      f0: "c0",
    });
  });
});

describe("optionsForUnion / applyChangeUnion", () => {
  const treeA: TableTree = {
    tableId: "TA",
    fields: [
      { fieldKey: "category", parentFieldKey: null },
      { fieldKey: "essence", parentFieldKey: "category" },
    ],
    edges: [
      {
        fieldKey: "category",
        code: "A1",
        parentFieldKey: "",
        parentCode: "",
        sortOrder: 0,
      },
      {
        fieldKey: "category",
        code: "A2",
        parentFieldKey: "",
        parentCode: "",
        sortOrder: 1,
      },
      {
        fieldKey: "essence",
        code: "E-A",
        parentFieldKey: "category",
        parentCode: "A1",
        sortOrder: 0,
      },
    ],
  };
  const treeB: TableTree = {
    tableId: "TB",
    fields: [
      { fieldKey: "category", parentFieldKey: null },
      { fieldKey: "essence", parentFieldKey: "category" },
    ],
    edges: [
      {
        fieldKey: "category",
        code: "B1",
        parentFieldKey: "",
        parentCode: "",
        sortOrder: 0,
      },
      {
        fieldKey: "category",
        code: "B2",
        parentFieldKey: "",
        parentCode: "",
        sortOrder: 1,
      },
      {
        fieldKey: "category",
        code: "B3",
        parentFieldKey: "",
        parentCode: "",
        sortOrder: 2,
      },
      {
        fieldKey: "essence",
        code: "E-B",
        parentFieldKey: "category",
        parentCode: "B1",
        sortOrder: 0,
      },
    ],
  };

  it("unions category codes 2+3 → 5", () => {
    const opts = optionsForUnion("category", {}, [treeA, treeB]);
    expect(opts.map((o) => o.code).sort()).toEqual([
      "A1",
      "A2",
      "B1",
      "B2",
      "B3",
    ]);
  });

  it("narrows essence to the table that owns the chosen category", () => {
    const opts = optionsForUnion("essence", { category: "B1" }, [treeA, treeB]);
    expect(opts.map((o) => o.code)).toEqual(["E-B"]);
    expect(opts[0]?.presentInTableIds).toEqual(["TB"]);
  });

  it("does not clear a child that remains valid in another table", () => {
    const shared: TableTree[] = [
      {
        tableId: "TA",
        fields: treeA.fields,
        edges: [
          ...treeA.edges,
          {
            fieldKey: "essence",
            code: "SHARED",
            parentFieldKey: "category",
            parentCode: "A1",
            sortOrder: 1,
          },
          {
            fieldKey: "essence",
            code: "SHARED",
            parentFieldKey: "category",
            parentCode: "A2",
            sortOrder: 2,
          },
        ],
      },
      {
        tableId: "TB",
        fields: treeB.fields,
        edges: [
          ...treeB.edges,
          {
            fieldKey: "essence",
            code: "SHARED",
            parentFieldKey: "category",
            parentCode: "B1",
            sortOrder: 1,
          },
        ],
      },
    ];
    const result = applyChangeUnion({
      fieldKey: "category",
      code: "B1",
      current: {
        category: "A1",
        essence: "SHARED",
      },
      trees: shared,
    });
    expect(result.values.category).toBe("B1");
    expect(result.values.essence).toBe("SHARED");
  });
});

describe("assertNoFieldCycle", () => {
  it("rejects self and descendant parents", () => {
    const fields = [
      { id: "1", parentFieldId: null },
      { id: "2", parentFieldId: "1" },
      { id: "3", parentFieldId: "2" },
    ];
    expect(() => assertNoFieldCycle(fields, "1", "1")).toThrow(ValidationError);
    expect(() => assertNoFieldCycle(fields, "1", "3")).toThrow(ValidationError);
    expect(() => assertNoFieldCycle(fields, "3", "1")).not.toThrow();
  });
});
