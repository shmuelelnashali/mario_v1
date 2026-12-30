import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { WorkRow } from "@/core/physical";
import type { TableFieldRef, TableTree } from "@/modules/standards/public";

import type { FieldRuleDto } from "../../../schemas";
import {
  buildFillPlan,
  codeForLabel,
  valueLabelsOf,
  type ValueLabel,
} from "../../../service/runs/fill-allowed";
import {
  tryApplyFill,
  type FillRowState,
} from "../../../service/runs/fill-apply";

const TABLE = "CTB-1";

/** "use" is a list: RES (מגורים), SHOP (מסחר). */
const tree: TableTree = {
  tableId: TABLE,
  fields: [{ fieldKey: "use", parentFieldKey: null }],
  edges: ["RES", "SHOP"].map((code, sortOrder) => ({
    fieldKey: "use",
    code,
    parentFieldKey: "",
    parentCode: "",
    sortOrder,
  })),
};

const labels: ValueLabel[] = [
  { tableId: TABLE, fieldKey: "use", code: "RES", label: "מגורים" },
  { tableId: TABLE, fieldKey: "use", code: "SHOP", label: "מסחר" },
];

function field(physical_name: string, fill_mode = "manual"): TableFieldRef {
  return {
    id: `TFD-${physical_name}`,
    catalog_id: "CAT-1",
    catalog_table_id: TABLE,
    data_type: "text",
    type_params: {},
    physical_name,
    fill_mode: fill_mode as TableFieldRef["fill_mode"],
    is_id: false,
  };
}

/** A suggestion: copy raw column `src` into the field, overwriting. */
function rawFill(): FieldRuleDto {
  return {
    id: "FRL-1",
    catalog_id: "CAT-1",
    table_field_id: "TFD-x",
    action: "fill",
    rule_id: null,
    source_kind: "raw_field",
    params: { column: "src" },
    conditions: [],
    rank: 0,
    write_mode: "overwrite",
    severity: null,
    is_active: true,
  } as unknown as FieldRuleDto;
}

function stateFor(
  fields: Record<string, string | null>,
  raw: string,
  handMapped: string[] = [],
): FillRowState {
  const work = {
    row_id: "R-1",
    mario_id: "M-1",
    ref_id: null,
    target_table_id: TABLE,
    instance_no: 0,
    row_version: 1,
    row_notes: {},
    sent_at: null,
    approved_at: null,
    fields: { ...fields },
  } satisfies WorkRow;
  const row: Record<string, string> = { "raw:src": raw };
  for (const [key, value] of Object.entries(fields)) row[key] = value ?? "";
  return {
    work,
    row,
    patch: {},
    notes: {},
    filled: new Set(),
    handMapped: new Set(handMapped),
    notesChanged: false,
  };
}

function apply(target: TableFieldRef, state: FillRowState) {
  return tryApplyFill({
    link: rawFill(),
    rule: null,
    field: target,
    plan: buildFillPlan([tree], labels),
    state,
  });
}

describe("a fill (suggestion) on a field mapped by hand", () => {
  it("leaves the value the user's mapping wrote", () => {
    const state = stateFor({ name: "from the mapping" }, "suggested", ["name"]);
    expect(apply(field("name"), state)).toBe(false);
    expect(state.patch).toEqual({});
  });

  it("still fills a field that is not mapped by hand", () => {
    const state = stateFor({ name: "old" }, "suggested", ["other"]);
    expect(apply(field("name"), state)).toBe(true);
    expect(state.patch).toEqual({ name: "suggested" });
  });
});

describe("a fill on a list field", () => {
  it("writes the code whose Hebrew label the raw value is", () => {
    const state = stateFor({ use: null }, " מגורים ");
    expect(apply(field("use", "options"), state)).toBe(true);
    expect(state.patch).toEqual({ use: "RES" });
  });

  it("still takes a code as it is", () => {
    const state = stateFor({ use: null }, "SHOP");
    expect(apply(field("use", "options"), state)).toBe(true);
    expect(state.patch).toEqual({ use: "SHOP" });
  });

  it("notes a value that is neither a code nor a label", () => {
    const state = stateFor({ use: null }, "תעשייה");
    expect(apply(field("use", "options"), state)).toBe(false);
    expect(state.notes).toEqual({ "fill_skipped:use": "value_not_allowed" });
  });
});

describe("codeForLabel", () => {
  const plan = buildFillPlan(
    [tree, { ...tree, tableId: "CTB-2" }],
    [
      ...labels,
      { tableId: "CTB-2", fieldKey: "use", code: "HOME", label: "מגורים" },
    ],
  );

  it("looks in the row's own table", () => {
    expect(
      codeForLabel({
        plan,
        work: { target_table_id: "CTB-2" },
        fieldKey: "use",
        value: "מגורים",
      }),
    ).toBe("HOME");
  });

  it("gives no code when tables disagree on an unassigned row", () => {
    expect(
      codeForLabel({
        plan,
        work: { target_table_id: null },
        fieldKey: "use",
        value: "מגורים",
      }),
    ).toBeNull();
    expect(
      codeForLabel({
        plan,
        work: { target_table_id: null },
        fieldKey: "use",
        value: "מסחר",
      }),
    ).toBe("SHOP");
  });
});

describe("valueLabelsOf", () => {
  it("names labels by table id and work column, active values only", () => {
    expect(
      valueLabelsOf({
        tables: [{ table_id: TABLE, table_key: "bld", name: "מבנים" }],
        fields: [
          {
            table_key: "bld",
            field_key: "use",
            physical_name: "bld_use",
            data_type: "text",
            type_params: {},
            fill_mode: "options",
            is_id: false,
            sort_order: 0,
            parent_field_key: null,
            depth: 0,
          },
        ],
        values: [
          {
            table_key: "bld",
            field_key: "use",
            code: "RES",
            label_he: "מגורים",
            status: "active",
          },
          {
            table_key: "bld",
            field_key: "use",
            code: "OLD",
            label_he: "ישן",
            status: "retired",
          },
        ],
      }),
    ).toEqual([
      { tableId: TABLE, fieldKey: "bld_use", code: "RES", label: "מגורים" },
    ]);
  });
});
