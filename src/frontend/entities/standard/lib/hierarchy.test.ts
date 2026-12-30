import { describe, expect, it } from "vitest";

import {
  fieldChain,
  fieldDescendantIds,
  groupNodesByParent,
  isFloatingNode,
  parentFieldCandidates,
  previewOptions,
} from "./hierarchy";
import type { TableFieldNode, TableFieldValue } from "../api/hierarchy-api";
import type { TableField } from "../api/table-fields-api";

function field(
  id: string,
  parent: string | null,
  overrides: Partial<TableField> = {},
): TableField {
  return {
    id,
    catalog_id: "CAT-1",
    catalog_table_id: "CTB-1",
    field_definition_id: `FLD-${id}`,
    data_type: "text",
    type_params: {},
    physical_name: id.toLowerCase(),
    fill_mode: "options",
    is_id: false,
    sort_order: 0,
    parent_field_id: parent,
    depth: 0,
    row_version: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function value(id: string, label: string): TableFieldValue {
  return {
    id,
    table_field_id: "TFD",
    code: id,
    label_he: label,
    status: "active",
    row_version: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  };
}

function node(
  id: string,
  valueId: string,
  options: { parent?: string | null; sort?: number } = {},
): TableFieldNode {
  return {
    id,
    table_field_id: "TFD",
    value_id: valueId,
    parent_field_id: null,
    parent_node_id: options.parent ?? null,
    sort_order: options.sort ?? 0,
    row_version: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  };
}

// A six-level chain: l1 > l2 > l3 > l4 > l5 > l6.
const CHAIN = ["l1", "l2", "l3", "l4", "l5", "l6"].map((id, index, ids) =>
  field(id, index === 0 ? null : (ids[index - 1] ?? null)),
);

describe("field chain helpers", () => {
  it("walks a six-level chain from the root down", () => {
    expect(fieldChain(CHAIN, "l6").map((item) => item.id)).toEqual([
      "l1",
      "l2",
      "l3",
      "l4",
      "l5",
      "l6",
    ]);
  });

  it("collects descendants at any depth", () => {
    expect([...fieldDescendantIds(CHAIN, "l2")].sort()).toEqual([
      "l3",
      "l4",
      "l5",
      "l6",
    ]);
  });

  it("never offers the field itself or a descendant as its parent", () => {
    const l2 = CHAIN[1] as TableField;
    const candidates = parentFieldCandidates(CHAIN, l2).map((item) => item.id);
    expect(candidates).toEqual(["l1"]);
  });

  it("offers only options fields of the same table", () => {
    const fields = [
      field("a", null),
      field("b", null, { fill_mode: "manual" }),
      field("c", null, { catalog_table_id: "CTB-2" }),
      field("d", null),
    ];
    expect(
      parentFieldCandidates(fields, fields[3] as TableField).map((f) => f.id),
    ).toEqual(["a"]);
  });

  it("stops on a corrupt cycle instead of looping", () => {
    const cyclic = [field("a", "b"), field("b", "a")];
    expect(fieldChain(cyclic, "a")).toHaveLength(2);
  });
});

describe("groupNodesByParent", () => {
  const parentValues = [value("road", "Road"), value("rail", "Rail")];
  const parentNodes = [
    node("pn1", "road", { sort: 0 }),
    node("pn2", "rail", { sort: 1 }),
  ];
  const values = [
    value("main", "Main"),
    value("side", "Side"),
    value("x", "X"),
  ];

  it("lists each parent node with its children, sorted, and keeps the same value under two parents", () => {
    const groups = groupNodesByParent({
      nodes: [
        node("c2", "side", { parent: "pn1", sort: 1 }),
        node("c1", "main", { parent: "pn1", sort: 0 }),
        node("c3", "main", { parent: "pn2" }),
      ],
      values,
      parentNodes,
      parentValues,
    });
    expect(groups.map((group) => group.parentValue?.code)).toEqual([
      "road",
      "rail",
    ]);
    expect(groups[0]?.children.map((child) => child.value?.code)).toEqual([
      "main",
      "side",
    ]);
    expect(groups[1]?.children.map((child) => child.value?.code)).toEqual([
      "main",
    ]);
  });

  it("includes parent nodes without children so children can be added", () => {
    const groups = groupNodesByParent({
      nodes: [],
      values,
      parentNodes,
      parentValues,
    });
    expect(groups.map((group) => group.children.length)).toEqual([0, 0]);
  });

  it("adds a trailing group for floating nodes only when there are some", () => {
    const withFloating = groupNodesByParent({
      nodes: [node("f", "x")],
      values,
      parentNodes,
      parentValues,
    });
    expect(withFloating.at(-1)).toMatchObject({ parentNode: null });
    expect(withFloating.at(-1)?.children).toHaveLength(1);
    expect(
      groupNodesByParent({ nodes: [], values, parentNodes, parentValues }),
    ).toHaveLength(2);
  });

  it("gives a root field (no parent nodes) a single group of its nodes", () => {
    const groups = groupNodesByParent({
      nodes: [node("a", "main"), node("b", "side", { sort: 1 })],
      values,
      parentNodes: [],
      parentValues: [],
    });
    expect(groups).toHaveLength(1);
    expect(groups[0]?.children.map((child) => child.value?.code)).toEqual([
      "main",
      "side",
    ]);
  });

  it("marks a parentless node of a child field as floating", () => {
    expect(isFloatingNode(node("n", "V"), { parent_field_id: "p" })).toBe(true);
    expect(isFloatingNode(node("n", "V"), { parent_field_id: null })).toBe(
      false,
    );
    expect(
      isFloatingNode(node("n", "V", { parent: "x" }), { parent_field_id: "p" }),
    ).toBe(false);
  });
});

describe("previewOptions", () => {
  const values = ["road", "rail", "main", "side", "float"].map((code) =>
    value(code, code),
  );
  const parentNodes = [node("pn1", "road"), node("pn2", "rail")];
  const nodes = [
    node("c1", "main", { parent: "pn1", sort: 0 }),
    node("c2", "side", { parent: "pn1", sort: 1 }),
    node("c3", "main", { parent: "pn2", sort: 0 }),
    node("c4", "float", { sort: 2 }),
  ];

  it("shows every value while the parent is empty, floating ones included", () => {
    const options = previewOptions({
      nodes,
      values,
      parentNodes,
      parentValueId: null,
    });
    expect(options.map((item) => item.code)).toEqual(["main", "side", "float"]);
  });

  it("narrows to the values under the chosen parent", () => {
    expect(
      previewOptions({ nodes, values, parentNodes, parentValueId: "road" }).map(
        (item) => item.code,
      ),
    ).toEqual(["main", "side"]);
    expect(
      previewOptions({ nodes, values, parentNodes, parentValueId: "rail" }).map(
        (item) => item.code,
      ),
    ).toEqual(["main"]);
  });

  it("hides floating values once a parent is chosen", () => {
    const options = previewOptions({
      nodes,
      values,
      parentNodes,
      parentValueId: "road",
    });
    expect(options.some((item) => item.code === "float")).toBe(false);
  });
});
