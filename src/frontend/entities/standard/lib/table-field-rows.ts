import type { FieldDefinition } from "../api/fields-api";
import type { TableField } from "../api/table-fields-api";

/** A table field joined with its library definition (key, label, review status). */
export type TableFieldRow = {
  field: TableField;
  definition: FieldDefinition | undefined;
  /** Label of the parent field, when the field has one. */
  parentLabel: string | null;
};

function displayLabel(
  field: TableField,
  definitions: ReadonlyMap<string, FieldDefinition>,
): string {
  return definitions.get(field.field_definition_id)?.label_he ?? "";
}

/**
 * Rows of one table for the editor: identity field first, then by `sort_order`.
 * `definitions` come from the field library (the table field carries only an id).
 */
export function toTableFieldRows(input: {
  fields: readonly TableField[];
  definitions: readonly FieldDefinition[];
  catalogTableId: string;
}): TableFieldRow[] {
  const byDefinition = new Map(input.definitions.map((def) => [def.id, def]));
  const byId = new Map(input.fields.map((field) => [field.id, field]));
  return input.fields
    .filter((field) => field.catalog_table_id === input.catalogTableId)
    .sort(
      (left, right) =>
        Number(right.is_id) - Number(left.is_id) ||
        left.sort_order - right.sort_order,
    )
    .map((field) => {
      const parent = field.parent_field_id
        ? byId.get(field.parent_field_id)
        : undefined;
      return {
        field,
        definition: byDefinition.get(field.field_definition_id),
        parentLabel: parent ? displayLabel(parent, byDefinition) : null,
      };
    });
}
