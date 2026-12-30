import { describe, expect, it } from "vitest";

import { buildSnapshot, type SnapshotBuildInput } from "../../service/snapshot";

function baseInput(
  overrides: Partial<SnapshotBuildInput> = {},
): SnapshotBuildInput {
  return {
    catalogId: "REP1",
    tables: [
      {
        id: "CTB1",
        key: "roads",
        display_name: "roads",
      },
    ],
    fields: [
      {
        id: "TFD1",
        catalog_table_id: "CTB1",
        field_key: "roads_id",
        data_type: "guid",
        type_params: {},
        physical_name: "roads_id",
        fill_mode: "manual",
        is_id: true,
        sort_order: -1,
        parent_field_id: null,
        depth: 0,
      },
      {
        id: "TFD2",
        catalog_table_id: "CTB1",
        field_key: "category",
        data_type: "text",
        type_params: {},
        physical_name: "category",
        fill_mode: "options",
        is_id: false,
        sort_order: 0,
        parent_field_id: null,
        depth: 0,
      },
    ],
    values: [
      {
        id: "TFV1",
        table_field_id: "TFD2",
        code: "A",
        label_he: "א",
        status: "active",
      },
    ],
    nodes: [
      {
        id: "TFN1",
        table_field_id: "TFD2",
        value_id: "TFV1",
        parent_field_id: null,
        parent_node_id: null,
        sort_order: 0,
      },
    ],
    ...overrides,
  };
}

describe("buildSnapshot", () => {
  it("includes field rules, table routes, and library rules in the snapshot", () => {
    const snapshot = buildSnapshot(
      baseInput({
        fieldRules: [
          {
            table_field_id: "TFD1",
            action: "check",
            rule_id: "RUL1",
            source_kind: null,
            params: {},
            conditions: [],
            rank: 0,
            write_mode: null,
            severity: "error",
            is_active: true,
          },
          {
            table_field_id: "TFD1",
            action: "fill",
            rule_id: null,
            source_kind: "fixed",
            params: { value: "x" },
            conditions: [],
            rank: 1,
            write_mode: "only_empty",
            severity: null,
            is_active: true,
          },
        ],
        tableRoutes: [
          {
            catalog_table_id: "CTB1",
            name: "roads",
            conditions: [],
            rank: 0,
            is_active: true,
          },
        ],
        rules: [
          {
            id: "RUL1",
            name: "required",
            description: null,
            action: "check",
            type: "required",
            transform_key: null,
            default_params: {},
            applicable_types: ["text"],
          },
          {
            id: "RUL-UNUSED",
            name: "unused",
            description: null,
            action: "check",
            type: "regex",
            transform_key: null,
            default_params: {},
            applicable_types: ["text"],
          },
        ],
      }),
    );
    expect(snapshot.field_rules.map((rule) => rule.action)).toEqual([
      "check",
      "fill",
    ]);
    expect(snapshot.field_rules[0]).toMatchObject({
      table_key: "roads",
      field_key: "roads_id",
      rule_id: "RUL1",
      severity: "error",
    });
    expect(snapshot.table_routes).toEqual([
      {
        table_key: "roads",
        name: "roads",
        conditions: [],
        rank: 0,
        is_active: true,
      },
    ]);
    // Only rules that some field rule links appear.
    expect(snapshot.rules.map((rule) => rule.id)).toEqual(["RUL1"]);
  });

  it("orders routes by rank, keeping the given order on a tie (the routing run's)", () => {
    const route = (table: string, name: string, rank: number) => ({
      catalog_table_id: table,
      name,
      conditions: [],
      rank,
      is_active: true,
    });
    const snapshot = buildSnapshot(
      baseInput({
        tables: [
          { id: "CTB1", key: "roads", display_name: "roads" },
          { id: "CTB2", key: "buildings", display_name: "buildings" },
        ],
        tableRoutes: [
          route("CTB1", "first on rank 1", 1),
          route("CTB2", "second on rank 1", 1),
          route("CTB1", "rank 0", 0),
        ],
      }),
    );
    expect(snapshot.table_routes.map((r) => r.name)).toEqual([
      "rank 0",
      "first on rank 1",
      "second on rank 1",
    ]);
  });

  it("builds distinct path_codes when the same mid code sits under different parents", () => {
    const snapshot = buildSnapshot({
      catalogId: "REP1",
      tables: [
        {
          id: "CTB1",
          key: "roads",
          display_name: "roads",
        },
      ],
      fields: [
        {
          id: "TFD_CAT",
          catalog_table_id: "CTB1",
          field_key: "category",
          data_type: "text",
          type_params: {},
          physical_name: "category",
          fill_mode: "options",
          is_id: false,
          sort_order: 0,
          parent_field_id: null,
          depth: 0,
        },
        {
          id: "TFD_ESS",
          catalog_table_id: "CTB1",
          field_key: "essence",
          data_type: "text",
          type_params: {},
          physical_name: "essence",
          fill_mode: "options",
          is_id: false,
          sort_order: 1,
          parent_field_id: "TFD_CAT",
          depth: 1,
        },
        {
          id: "TFD_SUB",
          catalog_table_id: "CTB1",
          field_key: "sub",
          data_type: "text",
          type_params: {},
          physical_name: "sub",
          fill_mode: "options",
          is_id: false,
          sort_order: 2,
          parent_field_id: "TFD_ESS",
          depth: 2,
        },
      ],
      values: [
        {
          id: "V_CAT_A",
          table_field_id: "TFD_CAT",
          code: "A",
          label_he: "א",
          status: "active",
        },
        {
          id: "V_CAT_B",
          table_field_id: "TFD_CAT",
          code: "B",
          label_he: "ב",
          status: "active",
        },
        {
          id: "V_ESS_X",
          table_field_id: "TFD_ESS",
          code: "X",
          label_he: "איקס",
          status: "active",
        },
        {
          id: "V_SUB_1",
          table_field_id: "TFD_SUB",
          code: "1",
          label_he: "אחד",
          status: "active",
        },
      ],
      nodes: [
        {
          id: "N_CAT_A",
          table_field_id: "TFD_CAT",
          value_id: "V_CAT_A",
          parent_field_id: null,
          parent_node_id: null,
          sort_order: 0,
        },
        {
          id: "N_CAT_B",
          table_field_id: "TFD_CAT",
          value_id: "V_CAT_B",
          parent_field_id: null,
          parent_node_id: null,
          sort_order: 1,
        },
        {
          id: "N_ESS_UNDER_A",
          table_field_id: "TFD_ESS",
          value_id: "V_ESS_X",
          parent_field_id: "TFD_CAT",
          parent_node_id: "N_CAT_A",
          sort_order: 0,
        },
        {
          id: "N_ESS_UNDER_B",
          table_field_id: "TFD_ESS",
          value_id: "V_ESS_X",
          parent_field_id: "TFD_CAT",
          parent_node_id: "N_CAT_B",
          sort_order: 0,
        },
        {
          id: "N_SUB_UNDER_A",
          table_field_id: "TFD_SUB",
          value_id: "V_SUB_1",
          parent_field_id: "TFD_ESS",
          parent_node_id: "N_ESS_UNDER_A",
          sort_order: 0,
        },
        {
          id: "N_SUB_UNDER_B",
          table_field_id: "TFD_SUB",
          value_id: "V_SUB_1",
          parent_field_id: "TFD_ESS",
          parent_node_id: "N_ESS_UNDER_B",
          sort_order: 0,
        },
      ],
    });

    const subPaths = snapshot.nodes
      .filter((n) => n.field_key === "sub")
      .map((n) => n.path_codes.join(">"))
      .sort();
    expect(subPaths).toEqual(["A>X>1", "B>X>1"]);
  });
});
