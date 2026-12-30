import { describe, expect, it } from "vitest";

import type { StandardSnapshot } from "../../service/snapshot";
import { snapshotTrees } from "../../service/snapshot-trees";

function field(input: {
  field_key: string;
  physical_name: string;
  parent_field_key?: string | null;
  is_id?: boolean;
}) {
  const {
    field_key,
    physical_name,
    parent_field_key = null,
    is_id: isId = false,
  } = input;
  const table_key = "roads";
  return {
    table_key,
    field_key,
    data_type: "text",
    type_params: {},
    physical_name,
    fill_mode: "options",
    is_id: isId,
    sort_order: 0,
    parent_field_key,
    depth: parent_field_key ? 1 : 0,
  };
}

const snapshot: StandardSnapshot = {
  version: 1,
  catalog_id: "CAT-1",
  tables: [
    {
      table_id: "CTB-1",
      table_key: "roads",
      name: "roads",
    },
  ],
  fields: [
    field({ field_key: "road_id", physical_name: "rid", is_id: true }),
    field({ field_key: "category", physical_name: "cat" }),
    field({
      field_key: "essence",
      physical_name: "ess",
      parent_field_key: "category",
    }),
  ],
  values: [],
  nodes: [
    {
      table_key: "roads",
      field_key: "essence",
      code: "E1",
      parent_field_key: "category",
      parent_code: "C1",
      path_codes: ["C1", "E1"],
      sort_order: 2,
      is_floating: false,
    },
  ],
  table_routes: [],
  field_rules: [],
  rules: [],
};

describe("snapshotTrees", () => {
  it("keys fields, edges and identity by work column when physical_name differs", () => {
    const { trees, identityColumnByTable } = snapshotTrees(snapshot);

    expect(identityColumnByTable.get("CTB-1")).toBe("rid");
    expect(trees).toHaveLength(1);
    expect(trees[0]?.fields).toEqual([
      { fieldKey: "rid", parentFieldKey: null },
      { fieldKey: "cat", parentFieldKey: null },
      { fieldKey: "ess", parentFieldKey: "cat" },
    ]);
    expect(trees[0]?.edges).toEqual([
      {
        fieldKey: "ess",
        code: "E1",
        parentFieldKey: "cat",
        parentCode: "C1",
        sortOrder: 2,
      },
    ]);
  });

  it("leaves a floating node's parent empty", () => {
    const floating: StandardSnapshot = {
      ...snapshot,
      nodes: [
        {
          table_key: "roads",
          field_key: "essence",
          code: "E9",
          parent_field_key: null,
          parent_code: null,
          path_codes: ["E9"],
          sort_order: 0,
          is_floating: true,
        },
      ],
    };

    const edge = snapshotTrees(floating).trees[0]?.edges[0];

    expect(edge?.parentFieldKey).toBe("");
    expect(edge?.parentCode).toBe("");
  });
});
