import { describe, expect, it } from "vitest";

import type { SnapshotNode, StandardSnapshot } from "../../service/snapshot";
import { toLookupRows } from "../../service/work-lookup";

function node(
  code: string,
  parentCode: string,
  pathCodes: string[],
): SnapshotNode {
  return {
    table_key: "green_areas",
    field_key: "z",
    code,
    parent_field_key: "y",
    parent_code: parentCode,
    path_codes: pathCodes,
    sort_order: 0,
    is_floating: false,
  };
}

function snapshotWith(nodes: SnapshotNode[]): StandardSnapshot {
  return {
    version: 1,
    catalog_id: "CAT-1",
    tables: [{ table_id: "CTB-G", table_key: "green_areas", name: "Green" }],
    fields: [],
    values: [],
    nodes,
    table_routes: [],
    field_rules: [],
    rules: [],
  };
}

describe("toLookupRows", () => {
  it("keeps a code under the same parent code once, however many paths reach it", () => {
    // LAWN sits under two different x values, so LAWN_1 under LAWN comes twice.
    const { nodeRows, pathRows } = toLookupRows(
      "CAT-1",
      snapshotWith([
        node("LAWN_1", "LAWN", ["PARK", "LAWN", "LAWN_1"]),
        node("LAWN_1", "LAWN", ["GARDEN", "LAWN", "LAWN_1"]),
        node("LAWN_2", "LAWN", ["PARK", "LAWN", "LAWN_2"]),
      ]),
    );

    expect(nodeRows.map((row) => row.code)).toEqual(["LAWN_1", "LAWN_2"]);
    // Each full path still counts on its own.
    expect(pathRows).toHaveLength(3);
  });
});
