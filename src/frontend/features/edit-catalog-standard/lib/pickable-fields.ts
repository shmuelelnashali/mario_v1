import type { FieldDefinition, TableField } from "@/entities/standard";

export type PickableField = {
  definition: FieldDefinition;
  /** Already a field of the target table in this version. */
  isInTable: boolean;
};

/**
 * Library fields the editor may add to a table: every `approved` field, plus
 * `proposed` / `rejected` ones submitted from this very catalog. Retired fields and
 * other catalogs' unapproved proposals never appear.
 */
export function pickableFields(input: {
  definitions: readonly FieldDefinition[];
  catalogId: string;
  tableFields: readonly TableField[];
  search: string;
}): PickableField[] {
  const inTable = new Set(
    input.tableFields.map((field) => field.field_definition_id),
  );
  const needle = input.search.trim().toLowerCase();
  return input.definitions
    .filter((definition) => {
      const isUsable =
        definition.status === "approved" ||
        ((definition.status === "proposed" ||
          definition.status === "rejected") &&
          definition.proposed_for_catalog_id === input.catalogId);
      const isMatch =
        needle === "" ||
        definition.key.toLowerCase().includes(needle) ||
        definition.label_he.toLowerCase().includes(needle);
      return isUsable && isMatch;
    })
    .map((definition) => ({
      definition,
      isInTable: inTable.has(definition.id),
    }))
    .sort((left, right) =>
      left.definition.key.localeCompare(right.definition.key),
    );
}
