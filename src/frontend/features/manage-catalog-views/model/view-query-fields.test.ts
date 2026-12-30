import { describe, expect, it } from "vitest";

import {
  collectQueryFields,
  hasRequiredViewFields,
  nextGeometryKey,
  pruneFieldKeys,
} from "./view-query-fields";
import type { FieldDefinition, TableField } from "@/entities/standard";
import { makeTableField } from "../../../../../tests/msw/standard-fixtures";

const TS = "2026-01-01T00:00:00.000Z";

function definition(
  overrides: Pick<FieldDefinition, "id" | "key" | "label_he">,
): FieldDefinition {
  return {
    description: null,
    notes: null,
    status: "approved",
    rejection_reason: null,
    proposed_by: "USR-TEST-1",
    proposed_for_catalog_id: "CAT-TEST-1",
    decided_by: "USR-TEST-1",
    decided_at: TS,
    is_system: false,
    created_at: TS,
    updated_at: TS,
    row_version: 1,
    ...overrides,
  };
}
describe("view query fields", () => {
  it("unions the same field key across tables and skips transliterated companions", () => {
    const definitions = [
      definition({ id: "FLD-E", key: "entity_id", label_he: "Entity" }),
      definition({ id: "FLD-G", key: "geom", label_he: "Geometry" }),
      definition({
        id: "FLD-T",
        key: "name_trnsltr",
        label_he: "Translated",
      }),
    ];
    const tableFields: TableField[] = [
      makeTableField({
        id: "TFD-1",
        field_definition_id: "FLD-E",
        physical_name: "entity_id",
        data_type: "guid",
      }),
      makeTableField({
        id: "TFD-2",
        catalog_table_id: "CTB-TEST-2",
        field_definition_id: "FLD-E",
        physical_name: "entity_id",
        data_type: "guid",
      }),
      makeTableField({
        id: "TFD-3",
        field_definition_id: "FLD-G",
        physical_name: "geom",
        data_type: "text",
      }),
      makeTableField({
        id: "TFD-4",
        catalog_table_id: "CTB-TEST-2",
        field_definition_id: "FLD-G",
        physical_name: "geom",
        data_type: "wkt",
      }),
      makeTableField({
        id: "TFD-5",
        field_definition_id: "FLD-T",
        physical_name: "name_trnsltr",
      }),
    ];

    const fields = collectQueryFields({
      tableIds: ["CTB-TEST-1", "CTB-TEST-2"],
      tableFields,
      definitions,
    });

    expect(fields.map((field) => field.key)).toEqual(["entity_id", "geom"]);
    expect(fields.find((field) => field.key === "geom")?.dataType).toBe("wkt");
  });

  it("requires entity and update keys among the selected fields", () => {
    const fields = [
      {
        key: "entity_id",
        label: "Entity",
        physicalName: "entity_id",
        dataType: "guid" as const,
      },
      {
        key: "last_update_mizpe",
        label: "Updated",
        physicalName: "last_update_mizpe",
        dataType: "date" as const,
      },
    ];
    expect(hasRequiredViewFields(["entity_id"], fields)).toBe(false);
    expect(
      hasRequiredViewFields(["entity_id", "last_update_mizpe"], fields),
    ).toBe(true);
  });

  it("matches the mandatory fields by key only", () => {
    const fields = [
      {
        key: "entity_id",
        label: "Entity",
        physicalName: "entity_id",
        dataType: "guid" as const,
      },
      {
        key: "updated",
        label: "Updated",
        physicalName: "last_update_mizpe",
        dataType: "date" as const,
      },
    ];
    expect(hasRequiredViewFields(["entity_id", "updated"], fields)).toBe(false);
    expect(
      hasRequiredViewFields(["entity_id", "last_update_mizpe"], fields),
    ).toBe(false);
  });

  it("drops keys that left the selected tables and clears a removed geometry field", () => {
    const fields = [
      {
        key: "geom",
        label: "Geometry",
        physicalName: "geom",
        dataType: "wkt" as const,
      },
    ];
    expect(pruneFieldKeys(["geom", "gone"], fields)).toEqual(["geom"]);
    expect(nextGeometryKey("geom", ["geom"], fields)).toBe("geom");
    expect(nextGeometryKey("geom", [], fields)).toBe("");
  });
});
