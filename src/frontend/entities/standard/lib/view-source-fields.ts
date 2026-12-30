import type { FieldDefinition } from "../api/fields-api";
import type { TableField } from "../api/table-fields-api";
import type { CatalogViewVersion } from "../api/views-api";

/** Catalog keys that must appear in every VIEW query. */
export const REQUIRED_VIEW_FIELD_KEYS = ["entity_id", "last_update_mizpe"];

export type ViewSourceField = {
  tableId: string;
  key: string;
  label: string;
  field: TableField;
};

/** Transliterated companion fields (`*_trnsltr`) stay out of VIEW queries. */
function isTranslatedCompanion(value: string): boolean {
  return value.toLowerCase().endsWith("_trnsltr");
}

export function isGeometryField(field: { dataType: string }): boolean {
  return field.dataType === "wkt";
}

/** Usable fields of the given tables, joined with their library key. */
export function collectViewSourceFields(input: {
  tableIds: readonly string[];
  tableFields: readonly TableField[];
  definitions: readonly FieldDefinition[];
}): ViewSourceField[] {
  const tableIds = new Set(input.tableIds);
  const byDefinition = new Map(
    input.definitions.map((definition) => [definition.id, definition]),
  );
  return input.tableFields.flatMap((field) => {
    const definition = byDefinition.get(field.field_definition_id);
    if (
      !definition ||
      !tableIds.has(field.catalog_table_id) ||
      isTranslatedCompanion(definition.key) ||
      isTranslatedCompanion(field.physical_name)
    ) {
      return [];
    }
    return [
      {
        tableId: field.catalog_table_id,
        key: definition.key,
        label: definition.label_he,
        field,
      },
    ];
  });
}

export function viewVersionFieldKeys(version: CatalogViewVersion): string[] {
  return [...version.fields]
    .sort((left, right) => left.sort_order - right.sort_order)
    .map((field) => field.field_key);
}
