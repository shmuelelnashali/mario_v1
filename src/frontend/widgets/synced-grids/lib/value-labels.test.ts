import type { ValueFormatterParams } from "ag-grid-community";
import { describe, expect, it } from "vitest";

import { withValueLabels } from "./value-labels";

type Row = { target_table_id: string | null };

const labels = { "CTB-1": "מבנים" };

function format(value: unknown): unknown {
  const def = withValueLabels<Row>({ field: "target_table_id" }, labels);
  if (typeof def.valueFormatter !== "function") {
    throw new Error("no formatter");
  }
  return def.valueFormatter({ value } as ValueFormatterParams<Row>);
}

describe("withValueLabels", () => {
  it("shows a stored id by its name", () => {
    expect(format("CTB-1")).toBe("מבנים");
  });

  it("shows an unknown id as it is, and an empty cell as empty", () => {
    expect(format("CTB-9")).toBe("CTB-9");
    expect(format(null)).toBe("");
  });

  it("turns off the filter, which would match ids, not names", () => {
    expect(
      withValueLabels<Row>(
        { field: "target_table_id", filter: "agTextColumnFilter" },
        labels,
      ).filter,
    ).toBe(false);
  });

  it("leaves a column without names as it is", () => {
    const def = { field: "target_table_id" as const };
    expect(withValueLabels<Row>(def, null)).toBe(def);
  });
});
