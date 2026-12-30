import { describe, expect, it } from "vitest";

import { isOutsideRowTable } from "./columns";
import type { DatasetGridColumn } from "./columns";

const column: DatasetGridColumn = {
  id: "asset_type",
  filter_id: "asset_type",
  kind: "text",
  edit: {
    fill_mode: "options",
    data_type: "text",
    parent_id: null,
    labels: {},
    table_ids: ["CTB-1", "CTB-2"],
  },
};

describe("isOutsideRowTable", () => {
  it("is true for a field the row's table does not have", () => {
    expect(isOutsideRowTable({ target_table_id: "CTB-3" }, column)).toBe(true);
  });

  it("is false for a field the row's table has", () => {
    expect(isOutsideRowTable({ target_table_id: "CTB-2" }, column)).toBe(false);
  });

  it("is false on a row not yet assigned", () => {
    expect(isOutsideRowTable({ target_table_id: null }, column)).toBe(false);
  });

  it("is false for a column with no standard field", () => {
    expect(
      isOutsideRowTable(
        { target_table_id: "CTB-3" },
        { ...column, edit: null },
      ),
    ).toBe(false);
  });
});
