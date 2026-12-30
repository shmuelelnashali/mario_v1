import { describe, expect, it } from "vitest";

import type { WorkRow } from "@/core/physical";
import type { TableFieldRef } from "@/modules/standards/public";

import type { ColumnFillPlan } from "../../../service/runs/column-fill-plan";
import { planMappedRow } from "../../../service/runs/mapping-fill";

const field = (overrides: Partial<TableFieldRef>): TableFieldRef => ({
  id: "TFD-1",
  catalog_id: "CAT-1",
  catalog_table_id: "TBL-1",
  data_type: "text",
  type_params: {},
  physical_name: "material",
  fill_mode: "raw_column",
  is_id: false,
  ...overrides,
});

const plan = (
  fieldKey: string,
  sourceName: string,
  overrides: Partial<ColumnFillPlan> = {},
): ColumnFillPlan => ({
  fieldKey,
  source: { source_name: sourceName, physical_name: sourceName.toLowerCase() },
  writeMode: "only_empty",
  fieldsByTable: new Map([["TBL-1", field({ physical_name: fieldKey })]]),
  shouldFillUnassigned: false,
  ...overrides,
});

const work = (overrides: Partial<WorkRow> = {}): WorkRow => ({
  row_id: "WRK-1",
  mario_id: "m-1",
  ref_id: null,
  target_table_id: "TBL-1",
  instance_no: 0,
  row_version: 7,
  row_notes: {},
  sent_at: null,
  approved_at: null,
  fields: { material: null, floors: null },
  ...overrides,
});

describe("planMappedRow", () => {
  it("writes every mapped column of the row's table in one update", () => {
    const update = planMappedRow({
      plans: [plan("material", "KIND"), plan("floors", "LEVELS")],
      work: work(),
      rawFields: { KIND: "concrete", LEVELS: "3" },
    });

    expect(update).toEqual({
      rowId: "WRK-1",
      patch: { material: "concrete", floors: "3" },
      expectedRowVersion: 7,
    });
  });

  it("keeps a filled cell when the mapping fills empty cells only", () => {
    const update = planMappedRow({
      plans: [plan("material", "KIND")],
      work: work({ fields: { material: "wood" } }),
      rawFields: { KIND: "concrete" },
    });

    expect(update).toBeNull();
  });

  it("overwrites a filled cell when the mapping was run so", () => {
    const update = planMappedRow({
      plans: [plan("material", "KIND", { writeMode: "overwrite" })],
      work: work({ fields: { material: "wood" } }),
      rawFields: { KIND: "concrete" },
    });

    expect(update?.patch).toEqual({ material: "concrete" });
  });

  it("notes a value the table's type does not take, and leaves the cell empty", () => {
    const typed = plan("floors", "LEVELS", {
      fieldsByTable: new Map([
        ["TBL-1", field({ physical_name: "floors", data_type: "long" })],
      ]),
      writeMode: "overwrite",
    });

    const update = planMappedRow({
      plans: [typed],
      work: work({ fields: { floors: "2" } }),
      rawFields: { LEVELS: "many" },
    });

    expect(update?.patch).toEqual({ floors: null });
    expect(update?.rowNotes).toHaveProperty("convert:floors");
  });

  it("changes nothing when the raw values are empty", () => {
    const update = planMappedRow({
      plans: [plan("material", "KIND")],
      work: work(),
      rawFields: {},
    });

    expect(update).toBeNull();
  });
});
