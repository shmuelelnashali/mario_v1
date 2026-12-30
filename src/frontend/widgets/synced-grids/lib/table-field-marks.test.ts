import { describe, expect, it } from "vitest";

import type { DatasetGridColumn } from "@/entities/dataset";

import {
  CELL_NOT_IN_TABLE_CLASS,
  withTableFieldMarks,
} from "./table-field-marks";

describe("withTableFieldMarks", () => {
  it("adds the grey rule only to columns of a standard field", () => {
    const columns: DatasetGridColumn[] = [
      {
        id: "asset_type",
        filter_id: "asset_type",
        kind: "text",
        edit: {
          fill_mode: "options",
          data_type: "text",
          parent_id: null,
          labels: {},
          table_ids: ["CTB-1"],
        },
      },
    ];
    const [field, other] = withTableFieldMarks(
      [{ field: "asset_type" }, { field: "mario_id" }],
      columns,
    );
    expect(field?.cellClassRules).toHaveProperty(CELL_NOT_IN_TABLE_CLASS);
    expect(other?.cellClassRules).toBeUndefined();
  });
});
