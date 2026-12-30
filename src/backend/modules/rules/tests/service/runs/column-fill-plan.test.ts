import { describe, expect, it } from "vitest";

import type { WorkRow } from "@/core/physical";
import type { TableFieldRef } from "@/modules/standards/public";

import {
  planFillRow,
  type ColumnFillPlan,
} from "../../../service/runs/column-fill-plan";

const field = (overrides: Partial<TableFieldRef>): TableFieldRef => ({
  id: "TFD-1",
  catalog_id: "CAT-1",
  catalog_table_id: "TBL-1",
  data_type: "text",
  type_params: {},
  physical_name: "name",
  fill_mode: "raw_column",
  is_id: false,
  ...overrides,
});

const plan = (
  writeMode: ColumnFillPlan["writeMode"],
  fields: TableFieldRef[] = [field({})],
  shouldFillUnassigned = true,
): ColumnFillPlan => ({
  fieldKey: "name",
  source: { source_name: "NAME", physical_name: "name_raw" },
  writeMode,
  fieldsByTable: new Map(fields.map((each) => [each.catalog_table_id, each])),
  shouldFillUnassigned,
});

const work = (overrides: Partial<WorkRow> = {}): WorkRow => ({
  row_id: "WRK-1",
  mario_id: "m-1",
  ref_id: null,
  target_table_id: null,
  instance_no: 0,
  row_version: 4,
  row_notes: {},
  sent_at: null,
  approved_at: null,
  fields: { name: null },
  ...overrides,
});

describe("planFillRow — fill empty cells only", () => {
  it("fills an empty cell with the raw value as is", () => {
    expect(
      planFillRow({
        plan: plan("only_empty"),
        work: work(),
        rawValue: " A 1 ",
      }),
    ).toEqual({
      rowId: "WRK-1",
      value: " A 1 ",
      expectedRowVersion: 4,
      rowNotes: null,
    });
  });

  it("treats a cell of spaces as empty", () => {
    const row = work({ fields: { name: "   " } });
    expect(
      planFillRow({ plan: plan("only_empty"), work: row, rawValue: "A" })
        ?.value,
    ).toBe("A");
  });

  it("keeps a filled cell", () => {
    const row = work({ fields: { name: "kept" } });
    expect(
      planFillRow({ plan: plan("only_empty"), work: row, rawValue: "A" }),
    ).toBeNull();
  });

  it("writes nothing for a blank raw value", () => {
    expect(
      planFillRow({ plan: plan("only_empty"), work: work(), rawValue: "  " }),
    ).toBeNull();
    expect(
      planFillRow({ plan: plan("only_empty"), work: work(), rawValue: null }),
    ).toBeNull();
  });
});

describe("planFillRow — overwrite", () => {
  it("replaces a filled cell", () => {
    const row = work({ fields: { name: "old" } });
    expect(
      planFillRow({ plan: plan("overwrite"), work: row, rawValue: "new" })
        ?.value,
    ).toBe("new");
  });

  it("clears the cell when the raw value is blank", () => {
    const row = work({ fields: { name: "old" } });
    const write = planFillRow({
      plan: plan("overwrite"),
      work: row,
      rawValue: "",
    });
    expect(write).not.toBeNull();
    expect(write?.value).toBeNull();
  });

  it("skips a cell that already holds the value", () => {
    const row = work({ fields: { name: "same" } });
    expect(
      planFillRow({ plan: plan("overwrite"), work: row, rawValue: "same" }),
    ).toBeNull();
  });
});

describe("planFillRow — rows", () => {
  it("leaves a sent row", () => {
    const row = work({ sent_at: "2026-01-01T00:00:00Z" });
    expect(
      planFillRow({ plan: plan("overwrite"), work: row, rawValue: "A" }),
    ).toBeNull();
  });

  it("leaves a row not yet assigned when the fill covers its tables only", () => {
    expect(
      planFillRow({
        plan: plan("overwrite", [field({})], false),
        work: work(),
        rawValue: "A",
      }),
    ).toBeNull();
  });

  it("leaves a row assigned to a table without the mapped field", () => {
    const row = work({ target_table_id: "TBL-OTHER" });
    expect(
      planFillRow({ plan: plan("overwrite"), work: row, rawValue: "A" }),
    ).toBeNull();
  });

  it("converts to the field's type for an assigned row", () => {
    const row = work({ target_table_id: "TBL-1" });
    const typed = plan("overwrite", [field({ data_type: "long" })]);
    expect(planFillRow({ plan: typed, work: row, rawValue: "12" })?.value).toBe(
      "12",
    );
  });

  it("clears the cell and notes why when the value does not convert", () => {
    const row = work({ target_table_id: "TBL-1", fields: { name: "7" } });
    const typed = plan("overwrite", [field({ data_type: "long" })]);
    const write = planFillRow({ plan: typed, work: row, rawValue: "abc" });
    expect(write?.value).toBeNull();
    expect(write?.rowNotes).toHaveProperty("convert:name");
  });

  it("drops an old conversion note once the value converts", () => {
    const row = work({
      target_table_id: "TBL-1",
      row_notes: { "convert:name": "bad", other: 1 },
    });
    const typed = plan("overwrite", [field({ data_type: "long" })]);
    expect(
      planFillRow({ plan: typed, work: row, rawValue: "5" })?.rowNotes,
    ).toEqual({ other: 1 });
  });
});
