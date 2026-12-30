import type { ColDef } from "ag-grid-community";
import { describe, expect, it } from "vitest";

import type { DatasetRow } from "@/entities/dataset";

import {
  CELL_ERROR_CLASS,
  CELL_WARNING_CLASS,
  cellTooltip,
  withValidationMarks,
} from "./validation-marks";

const row = (issues: unknown[]): DatasetRow => ({
  row_id: "WRK-1",
  mario_id: "m",
  mario_cursor: "c",
  mario_selected: false,
  validation_issues: issues,
});

const tooBig = {
  field: "floors",
  rule_id: "R",
  check: "range",
  severity: "error",
  reason: "too_big",
  value: "55",
  limit: 40,
};
const longName = {
  field: "name",
  rule_id: "L",
  check: "length",
  severity: "warning",
  reason: "too_long",
  value: "abcdef",
  limit: 5,
};

type ClassRule = (params: { data: DatasetRow }) => boolean;

function ruleOf(def: ColDef<DatasetRow> | undefined, name: string) {
  const rules = def?.cellClassRules as Record<string, ClassRule> | undefined;
  return rules?.[name];
}

const defs: ColDef<DatasetRow>[] = [
  { field: "floors" },
  { field: "name" },
  { field: "validation_status", colId: "e:validation_status" },
];

describe("withValidationMarks", () => {
  const marked = withValidationMarks(defs);

  it("hides the status column but keeps it, so its filter still applies", () => {
    const status = marked[2];
    expect(marked.map((def) => def.field)).toEqual([
      "floors",
      "name",
      "validation_status",
    ]);
    expect(status?.colId).toBe("e:validation_status");
    expect(status?.hide).toBe(true);
    expect(status?.lockVisible).toBe(true);
    expect(status?.cellClassRules).toBeUndefined();
  });

  it("paints a cell by the worst of its own issues", () => {
    const data = row([tooBig, longName]);
    const floors = marked[0];
    const name = marked[1];
    expect(ruleOf(floors, CELL_ERROR_CLASS)?.({ data })).toBe(true);
    expect(ruleOf(floors, CELL_WARNING_CLASS)?.({ data })).toBe(false);
    expect(ruleOf(name, CELL_WARNING_CLASS)?.({ data })).toBe(true);
    expect(ruleOf(name, CELL_ERROR_CLASS)?.({ data })).toBe(false);
  });

  it("leaves a valid cell unpainted", () => {
    const data = row([]);
    expect(ruleOf(marked[0], CELL_ERROR_CLASS)?.({ data })).toBe(false);
    expect(ruleOf(marked[0], CELL_WARNING_CLASS)?.({ data })).toBe(false);
  });
});

describe("cellTooltip", () => {
  it("lists the cell's own messages, one per line", () => {
    const data = row([tooBig, longName, { ...tooBig, rule_id: "R2" }]);
    expect(cellTooltip(data, "floors")).toBe(
      "✗ ערך גדול מדי – «floors» הוא 55, והמקסימום הוא 40\n✗ ערך גדול מדי – «floors» הוא 55, והמקסימום הוא 40",
    );
    expect(cellTooltip(data, "name")).toBe(
      "⚠ טקסט ארוך מדי – «name» באורך 6 תווים, ומותרים עד 5",
    );
  });

  it("has no tooltip for a valid cell, or a column without a field", () => {
    expect(cellTooltip(row([tooBig]), "name")).toBeUndefined();
    expect(cellTooltip(row([tooBig]), undefined)).toBeUndefined();
  });
});
