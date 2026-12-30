import "server-only";

// Output columns are named after the field key, so only the key counts.
export const REQUIRED_VIEW_FIELD_KEYS = ["entity_id", "last_update_mizpe"];

/** Transliterated companion fields (`*_trnsltr`) stay out of VIEW queries. */
export function isTranslatedCompanion(name: string): boolean {
  return name.toLowerCase().endsWith("_trnsltr");
}

export function isViewFieldUsable(field: {
  key: string;
  physicalName: string;
}): boolean {
  return (
    !isTranslatedCompanion(field.key) &&
    !isTranslatedCompanion(field.physicalName)
  );
}

/**
 * The source column behind each selected field, per table that has it.
 * Transliterated fields join this list once transliteration is opened.
 */
export function collectSourceColumns(input: {
  tableIds: readonly string[];
  fieldKeys: readonly string[];
  sources: readonly {
    catalog_table_id: string;
    field_key: string;
    physical_name: string;
  }[];
}): { table_id: string; field_key: string; physical_name: string }[] {
  const byPosition = new Map(
    input.sources
      .filter((source) =>
        isViewFieldUsable({
          key: source.field_key,
          physicalName: source.physical_name,
        }),
      )
      .map((source) => [
        `${source.catalog_table_id}\u0000${source.field_key}`,
        source,
      ]),
  );
  return input.tableIds.flatMap((tableId) =>
    input.fieldKeys.flatMap((fieldKey) => {
      const source = byPosition.get(`${tableId}\u0000${fieldKey}`);
      return source
        ? [
            {
              table_id: tableId,
              field_key: fieldKey,
              physical_name: source.physical_name,
            },
          ]
        : [];
    }),
  );
}
