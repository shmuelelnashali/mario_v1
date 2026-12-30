import { describe, expect, it } from "vitest";

import type { DatasetGridColumn, DatasetRow } from "@/entities/dataset";

import {
  ancestorValues,
  cellText,
  isEditableColumn,
  rowVersionOf,
  targetTableOf,
  toPatchValue,
} from "./cell-values";

const listColumn = (
  id: string,
  parentId: string | null = null,
): DatasetGridColumn => ({
  id,
  filter_id: id,
  kind: "text",
  edit: {
    fill_mode: "options",
    data_type: "text",
    parent_id: parentId,
    labels: {},
  },
});

const row = (values: Record<string, unknown>): DatasetRow => ({
  row_id: "WRK-1",
  mario_id: "m-1",
  mario_cursor: "c",
  mario_selected: false,
  ...values,
});

describe("cellText", () => {
  it.each([
    ["abc", "abc"],
    [12, "12"],
    [true, "true"],
    [null, ""],
    [undefined, ""],
    [{ a: 1 }, ""],
  ])("reads %j as %j", (value, expected) => {
    expect(cellText(value)).toBe(expected);
  });
});

describe("toPatchValue", () => {
  it("trims the value and turns blank into a clear", () => {
    expect(toPatchValue("  Herzl 5 ")).toBe("Herzl 5");
    expect(toPatchValue("   ")).toBeNull();
    expect(toPatchValue(null)).toBeNull();
  });
});

describe("ancestorValues", () => {
  const columns = [
    listColumn("land_use"),
    listColumn("use_type", "land_use"),
    listColumn("use_detail", "use_type"),
  ];
  const detail = columns[2] as DatasetGridColumn;

  it("collects every ancestor's value up the hierarchy", () => {
    expect(
      ancestorValues(
        columns,
        detail,
        row({ use_type: "EDUCATION", land_use: "PUBLIC" }),
      ),
    ).toEqual({ use_type: "EDUCATION", land_use: "PUBLIC" });
  });

  it("skips blank ancestors but keeps walking up", () => {
    expect(
      ancestorValues(
        columns,
        detail,
        row({ use_type: null, land_use: "PUBLIC" }),
      ),
    ).toEqual({ land_use: "PUBLIC" });
  });

  it("stops on a cycle instead of looping", () => {
    const loop = [listColumn("a", "b"), listColumn("b", "a")];
    expect(
      ancestorValues(
        loop,
        loop[0] as DatasetGridColumn,
        row({ a: "1", b: "2" }),
      ),
    ).toEqual({ b: "2" });
  });
});

describe("row fields", () => {
  it("reads the row version and target table when present", () => {
    const data = row({ row_version: 7, target_table_id: "TBL-1" });
    expect(rowVersionOf(data)).toBe(7);
    expect(targetTableOf(data)).toBe("TBL-1");
  });

  it("gives null for a row without them", () => {
    expect(rowVersionOf(row({}))).toBeNull();
    expect(targetTableOf(row({ target_table_id: null }))).toBeNull();
    expect(rowVersionOf(undefined)).toBeNull();
  });
});

describe("isEditableColumn", () => {
  const manual = (dataType: string): DatasetGridColumn => ({
    id: "x",
    filter_id: "x",
    kind: "text",
    edit: {
      fill_mode: "manual",
      data_type: dataType,
      parent_id: null,
      labels: {},
    },
  });

  it("edits list fields and plain typed fields", () => {
    expect(isEditableColumn(listColumn("land_use"))).toBe(true);
    expect(isEditableColumn(manual("text"))).toBe(true);
    expect(isEditableColumn(manual("double"))).toBe(true);
  });

  it("keeps ids, geometry and system columns read-only", () => {
    expect(isEditableColumn(manual("guid"))).toBe(false);
    expect(isEditableColumn(manual("wkt"))).toBe(false);
    expect(
      isEditableColumn({
        id: "mario_id",
        filter_id: "mario_id",
        kind: "text",
        edit: null,
      }),
    ).toBe(false);
  });
});
