import { describe, expect, it } from "vitest";

import type { StandardSnapshot } from "@/modules/standards/public";

import { gridColumnEdits } from "../../service/grid-column-edits";

type Field = StandardSnapshot["fields"][number];

const field = (overrides: Partial<Field>): Field => ({
  table_key: "roads",
  field_key: "x",
  data_type: "text",
  type_params: {},
  physical_name: overrides.field_key ?? "x",
  fill_mode: "manual",
  is_id: false,
  sort_order: 0,
  parent_field_key: null,
  depth: 0,
  ...overrides,
});

const snapshot = (
  fields: Field[],
  values: StandardSnapshot["values"] = [],
  tables: StandardSnapshot["tables"] = [],
): StandardSnapshot => ({
  version: 1,
  catalog_id: "CAT-1",
  tables,
  fields,
  values,
  nodes: [],
  table_routes: [],
  field_rules: [],
  rules: [],
});

describe("gridColumnEdits", () => {
  it("describes a list field with its parent column and Hebrew labels", () => {
    const edits = gridColumnEdits(
      snapshot(
        [
          field({ field_key: "road_class", fill_mode: "options" }),
          field({
            field_key: "road_type",
            fill_mode: "options",
            parent_field_key: "road_class",
            depth: 1,
          }),
        ],
        [
          {
            table_key: "roads",
            field_key: "road_type",
            code: "LOCAL",
            label_he: "מקומית",
            status: "active",
          },
        ],
      ),
    );
    expect(edits.get("road_type")).toEqual({
      fill_mode: "options",
      data_type: "text",
      parent_id: "road_class",
      labels: { LOCAL: "מקומית" },
      raw_tables: [],
      table_ids: [],
    });
  });

  it("gives no edit to the identity field", () => {
    const edits = gridColumnEdits(
      snapshot([
        field({ field_key: "roads_id", data_type: "guid", is_id: true }),
      ]),
    );
    expect(edits.has("roads_id")).toBe(false);
  });

  it("treats a shared field as a list when any table lists its values", () => {
    const edits = gridColumnEdits(
      snapshot([
        field({ table_key: "roads", field_key: "status" }),
        field({
          table_key: "utilities",
          field_key: "status",
          fill_mode: "options",
        }),
      ]),
    );
    expect(edits.get("status")?.fill_mode).toBe("options");
  });

  it("marks a field mapped from a raw column, unless a table lists its values", () => {
    const edits = gridColumnEdits(
      snapshot([
        field({ field_key: "name", fill_mode: "raw_column" }),
        field({ table_key: "parks", field_key: "name", fill_mode: "manual" }),
        field({ field_key: "kind", fill_mode: "raw_column" }),
        field({ table_key: "parks", field_key: "kind", fill_mode: "options" }),
      ]),
    );
    expect(edits.get("name")?.fill_mode).toBe("raw_column");
    expect(edits.get("kind")?.fill_mode).toBe("options");
  });

  it("leaves retired values out of the labels", () => {
    const edits = gridColumnEdits(
      snapshot(
        [field({ field_key: "surface", fill_mode: "options" })],
        [
          {
            table_key: "roads",
            field_key: "surface",
            code: "OLD",
            label_he: "ישן",
            status: "retired",
          },
        ],
      ),
    );
    expect(edits.get("surface")?.labels).toEqual({});
  });

  it("maps the parent by its work column when it differs from the field key", () => {
    const edits = gridColumnEdits(
      snapshot([
        field({
          field_key: "category",
          physical_name: "cat_col",
          fill_mode: "options",
        }),
        field({
          field_key: "kind",
          fill_mode: "options",
          parent_field_key: "category",
          depth: 1,
        }),
      ]),
    );
    expect(edits.get("kind")?.parent_id).toBe("cat_col");
  });

  it("lists the tables that fill a shared column from a raw column", () => {
    const edits = gridColumnEdits(
      snapshot(
        [
          field({
            table_key: "buildings",
            field_key: "status",
            fill_mode: "raw_column",
          }),
          field({
            table_key: "parks",
            field_key: "status",
            fill_mode: "manual",
          }),
          field({
            table_key: "roads",
            field_key: "status",
            fill_mode: "raw_column",
          }),
        ],
        [],
        [
          { table_id: "CTB-1", table_key: "buildings", name: "מבנים" },
          { table_id: "CTB-2", table_key: "parks", name: "פארקים" },
          { table_id: "CTB-3", table_key: "roads", name: "כבישים" },
        ],
      ),
    );
    expect(edits.get("status")?.raw_tables).toEqual([
      { id: "CTB-1", name: "מבנים" },
      { id: "CTB-3", name: "כבישים" },
    ]);
  });

  it("lists every table that has a shared column, and only those", () => {
    const edits = gridColumnEdits(
      snapshot(
        [
          field({ table_key: "buildings", field_key: "status" }),
          field({ table_key: "roads", field_key: "status" }),
          field({ table_key: "parks", field_key: "area" }),
        ],
        [],
        [
          { table_id: "CTB-1", table_key: "buildings", name: "מבנים" },
          { table_id: "CTB-2", table_key: "parks", name: "פארקים" },
          { table_id: "CTB-3", table_key: "roads", name: "כבישים" },
        ],
      ),
    );
    expect(edits.get("status")?.table_ids).toEqual(["CTB-1", "CTB-3"]);
    expect(edits.get("area")?.table_ids).toEqual(["CTB-2"]);
  });
});
