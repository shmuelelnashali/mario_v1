import { describe, expect, it } from "vitest";

import type { WorkRow } from "@/core/physical";
import type { TableTree } from "@/modules/standards/public";

import { planInferredTarget } from "../../service/infer-target";

const buildings: TableTree = {
  tableId: "CTB-B",
  fields: [
    { fieldKey: "a", parentFieldKey: null },
    { fieldKey: "b", parentFieldKey: "a" },
    { fieldKey: "buildings_id", parentFieldKey: null },
  ],
  edges: [
    {
      fieldKey: "a",
      code: "A1",
      parentFieldKey: "",
      parentCode: "",
      sortOrder: 0,
    },
    {
      fieldKey: "b",
      code: "B1",
      parentFieldKey: "a",
      parentCode: "A1",
      sortOrder: 0,
    },
  ],
};
const parks: TableTree = {
  tableId: "CTB-P",
  fields: [
    { fieldKey: "x", parentFieldKey: null },
    { fieldKey: "y", parentFieldKey: "x" },
  ],
  edges: [
    {
      fieldKey: "x",
      code: "X1",
      parentFieldKey: "",
      parentCode: "",
      sortOrder: 0,
    },
    {
      fieldKey: "y",
      code: "Y1",
      parentFieldKey: "x",
      parentCode: "X1",
      sortOrder: 0,
    },
  ],
};

const fieldKeys = ["a", "b", "buildings_id", "x", "y"];
const ctx = {
  trees: [buildings, parks],
  identityByTable: new Map([["CTB-B", "BUILDINGS_ID"]]),
  fieldMetas: [],
  fieldKeys,
};

function row(
  fields: Record<string, string | null>,
  extra: Partial<WorkRow> = {},
): WorkRow {
  return {
    row_id: "R1",
    mario_id: "M1",
    ref_id: null,
    target_table_id: null,
    instance_no: 0,
    row_version: 3,
    row_notes: {},
    sent_at: null,
    approved_at: null,
    fields: Object.fromEntries(
      fieldKeys.map((key) => [key, fields[key] ?? null]),
    ),
    ...extra,
  };
}

describe("planInferredTarget", () => {
  it("assigns an unassigned row to the table of its top hierarchy value", () => {
    const change = planInferredTarget(ctx, row({ a: "A1", b: "B1" }));
    expect(change?.update.targetTableId).toBe("CTB-B");
    expect(change?.update.expectedRowVersion).toBe(3);
    // The new table's identity is minted, as a manual assignment does.
    expect(change?.update.patch?.buildings_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("leaves an assigned or a sent row alone", () => {
    expect(
      planInferredTarget(ctx, row({ a: "A1" }, { target_table_id: "CTB-P" })),
    ).toBeNull();
    expect(
      planInferredTarget(ctx, row({ a: "A1" }, { sent_at: "2026-01-01" })),
    ).toBeNull();
  });

  it("leaves a row whose top value is empty or names no table", () => {
    expect(planInferredTarget(ctx, row({ b: "B1" }))).toBeNull();
    expect(planInferredTarget(ctx, row({ a: "nope" }))).toBeNull();
  });

  it("skips a table added after the Dataset was created", () => {
    const late = { ...ctx, identityByTable: new Map([["CTB-P", "PARKS_ID"]]) };
    expect(planInferredTarget(late, row({ x: "X1" }))).toBeNull();
  });
});
