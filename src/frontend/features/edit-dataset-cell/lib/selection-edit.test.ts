import { describe, expect, it } from "vitest";

import type { DatasetGridColumn, DatasetRow } from "@/entities/dataset";

import { selectionEditOf } from "./selection-edit";

const row = (selected: boolean): DatasetRow => ({
  row_id: "WRK-1",
  mario_id: "m-1",
  mario_cursor: "c",
  mario_selected: selected,
  row_version: 2,
});

const edit = (
  overrides: Partial<Parameters<typeof selectionEditOf>[0]> = {},
): Parameters<typeof selectionEditOf>[0] => ({
  data: row(true),
  colDef: { field: "status", headerName: "סטטוס" },
  oldValue: "ACTIVE",
  newValue: "PLANNED",
  ...overrides,
});

describe("selectionEditOf", () => {
  it("covers the selection when a selected row is edited with several selected", () => {
    expect(selectionEditOf(edit(), 5)).toEqual({
      fieldKey: "status",
      columnName: "סטטוס",
      value: "PLANNED",
      valueText: "PLANNED",
      count: 5,
    });
  });

  it("edits a row outside the selection alone", () => {
    expect(selectionEditOf(edit({ data: row(false) }), 5)).toBeNull();
  });

  it("edits the only selected row alone", () => {
    expect(selectionEditOf(edit(), 1)).toBeNull();
  });

  it("asks nothing when the cell is left as it was", () => {
    expect(selectionEditOf(edit({ newValue: " ACTIVE " }), 5)).toBeNull();
  });

  it("clears the column when the new value is blank", () => {
    expect(selectionEditOf(edit({ newValue: "" }), 3)?.value).toBeNull();
  });

  it("falls back to the column id when the column has no header", () => {
    expect(
      selectionEditOf(edit({ colDef: { field: "status" } }), 3)?.columnName,
    ).toBe("status");
  });

  it("names the value as the column shows it", () => {
    const tables: DatasetGridColumn = {
      id: "target_table_id",
      filter_id: "target_table_id",
      kind: "text",
      edit: null,
      value_labels: { "CTB-1": "מבנים" },
    };
    const picked = edit({
      colDef: { field: "target_table_id" },
      oldValue: null,
      newValue: "CTB-1",
    });

    const selection = selectionEditOf(picked, 3, [tables]);

    expect(selection).toMatchObject({ value: "CTB-1", valueText: "מבנים" });
  });
});
