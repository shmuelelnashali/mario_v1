import type {
  CatalogTable,
  FieldDefinition,
  TableField,
} from "@/shared/api/generated";

import { makeTableField } from "./standard-fixtures";

const TS = "2026-01-01T00:00:00.000Z";

export function makeViewTable(
  id: string,
  overrides: Partial<CatalogTable> = {},
): CatalogTable {
  return {
    id,
    catalog_id: "CAT-TEST-1",
    key: id.toLowerCase(),
    alias: id,
    display_name: `Table ${id}`,
    description: null,
    sde_owner: "",
    sde_password: "",
    is_active: true,
    created_at: TS,
    updated_at: TS,
    row_version: 1,
    ...overrides,
  };
}

export function makeViewDefinition(key: string): FieldDefinition {
  return {
    id: `FLD-${key}`,
    key,
    label_he: `Label ${key}`,
    description: null,
    notes: null,
    status: "approved",
    rejection_reason: null,
    proposed_by: "USR-TEST-1",
    proposed_for_catalog_id: null,
    decided_by: null,
    decided_at: null,
    is_system: false,
    created_at: TS,
    updated_at: TS,
    row_version: 1,
  };
}

export function makeViewField(
  tableId: string,
  key: string,
  overrides: Partial<TableField> = {},
): TableField {
  return makeTableField({
    id: `${tableId}-${key}`,
    catalog_table_id: tableId,
    field_definition_id: `FLD-${key}`,
    physical_name: key,
    ...overrides,
  });
}
