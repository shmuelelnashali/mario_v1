import { describe, expect, it } from "vitest";

import { pickableFields } from "./pickable-fields";
import type { FieldDefinition } from "@/entities/standard";
import { makeTableField } from "../../../../../tests/msw/standard-fixtures";

function definition(
  id: string,
  key: string,
  status: FieldDefinition["status"],
): FieldDefinition {
  return {
    id,
    key,
    label_he: `label ${key}`,
    description: null,
    notes: null,
    status,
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

function inCatalog(item: FieldDefinition, catalog: string): FieldDefinition {
  return { ...item, proposed_for_catalog_id: catalog };
}

const definitions = [
  definition("1", "b_approved", "approved"),
  inCatalog(definition("2", "a_mine_proposed", "proposed"), "CAT-1"),
  inCatalog(definition("3", "c_theirs_proposed", "proposed"), "CAT-2"),
  inCatalog(definition("4", "d_mine_rejected", "rejected"), "CAT-1"),
  definition("5", "e_retired", "retired"),
];

describe("pickableFields", () => {
  it("offers approved fields and this catalog's own proposals, sorted by key", () => {
    const result = pickableFields({
      definitions,
      catalogId: "CAT-1",
      tableFields: [],
      search: "",
    });
    expect(result.map((item) => item.definition.key)).toEqual([
      "a_mine_proposed",
      "b_approved",
      "d_mine_rejected",
    ]);
  });

  it("marks fields already in the table", () => {
    const result = pickableFields({
      definitions,
      catalogId: "CAT-1",
      tableFields: [makeTableField({ id: "TFD-1", field_definition_id: "1" })],
      search: "",
    });
    expect(result.find((item) => item.definition.id === "1")?.isInTable).toBe(
      true,
    );
  });

  it("searches by key or label, case-insensitively", () => {
    const byKey = pickableFields({
      definitions,
      catalogId: "CAT-1",
      tableFields: [],
      search: "B_APP",
    });
    expect(byKey).toHaveLength(1);
    expect(
      pickableFields({
        definitions,
        catalogId: "CAT-1",
        tableFields: [],
        search: "label a_mine",
      }),
    ).toHaveLength(1);
  });
});
