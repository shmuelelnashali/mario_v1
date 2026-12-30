import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { conditionRow } from "../../service/condition-row";

describe("conditionRow", () => {
  it("reads work fields by key and raw columns as raw:<name>, empty as ''", () => {
    expect(
      conditionRow({
        fields: { floors: "3", name: null },
        raw: { KIND: "line", NOTE: null },
        targetTableId: "CTB-1",
      }),
    ).toEqual({
      floors: "3",
      name: "",
      "raw:KIND": "line",
      "raw:NOTE": "",
      target_table_id: "CTB-1",
    });
  });

  it("gives a row with no table an empty target_table_id, and no raw when none was read", () => {
    expect(conditionRow({ fields: { a: "1" }, targetTableId: null })).toEqual({
      a: "1",
      target_table_id: "",
    });
  });

  it("lets no field shadow the row's target table", () => {
    expect(
      conditionRow({
        fields: { target_table_id: "from a field" },
        targetTableId: "CTB-1",
      }).target_table_id,
    ).toBe("CTB-1");
  });
});
