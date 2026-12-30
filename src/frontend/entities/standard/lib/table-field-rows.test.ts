import { describe, expect, it } from "vitest";

import { toTableFieldRows } from "./table-field-rows";
import type { FieldDefinition } from "../api/fields-api";
import { makeTableField } from "../../../../../tests/msw/standard-fixtures";

function definition(id: string, key: string, label: string): FieldDefinition {
  return {
    id,
    key,
    label_he: label,
    description: null,
    notes: null,
    status: "approved",
    rejection_reason: null,
    proposed_by: "USR-1",
    proposed_for_catalog_id: null,
    decided_by: null,
    decided_at: null,
    is_system: false,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    row_version: 1,
  };
}

const definitions = [
  definition("FLD-A", "category", "Category"),
  definition("FLD-B", "essence", "Essence"),
];

describe("toTableFieldRows", () => {
  it("keeps only the table's fields, identity first, then by sort_order", () => {
    const rows = toTableFieldRows({
      catalogTableId: "CTB-1",
      definitions,
      fields: [
        makeTableField({ id: "B", catalog_table_id: "CTB-1", sort_order: 2 }),
        makeTableField({ id: "OTHER", catalog_table_id: "CTB-2" }),
        makeTableField({ id: "A", catalog_table_id: "CTB-1", sort_order: 1 }),
        makeTableField({
          id: "ID",
          catalog_table_id: "CTB-1",
          is_id: true,
          sort_order: 9,
        }),
      ],
    });
    expect(rows.map((row) => row.field.id)).toEqual(["ID", "A", "B"]);
  });

  it("joins the library definition and the parent's label", () => {
    const rows = toTableFieldRows({
      catalogTableId: "CTB-1",
      definitions,
      fields: [
        makeTableField({
          id: "P",
          catalog_table_id: "CTB-1",
          field_definition_id: "FLD-A",
        }),
        makeTableField({
          id: "C",
          catalog_table_id: "CTB-1",
          field_definition_id: "FLD-B",
          parent_field_id: "P",
          sort_order: 1,
        }),
      ],
    });
    expect(rows[1]).toMatchObject({
      definition: { key: "essence" },
      parentLabel: "Category",
    });
    expect(rows[0]?.parentLabel).toBeNull();
  });

  it("tolerates a definition the user cannot see", () => {
    const rows = toTableFieldRows({
      catalogTableId: "CTB-1",
      definitions: [],
      fields: [makeTableField({ id: "A", catalog_table_id: "CTB-1" })],
    });
    expect(rows[0]?.definition).toBeUndefined();
  });
});
