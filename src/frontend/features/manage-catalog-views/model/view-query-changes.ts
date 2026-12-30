import type { ViewQueryFormValues } from "./view-query-schema";
import type { CatalogTable } from "@/entities/catalog";
import type { FieldDefinition } from "@/entities/standard";
import { copy } from "@/shared/copy";

const formCopy = copy.catalogs.views.form;

export type ViewQueryChange = {
  label: string;
  before: string;
  after: string;
  isCode: boolean;
};

type ChangeSource = {
  label: string;
  before: readonly string[];
  after: readonly string[];
  names?: ReadonlyMap<string, string>;
  isCode?: boolean;
};

function display(
  values: readonly string[],
  names?: ReadonlyMap<string, string>,
) {
  return values.map((value) => names?.get(value) ?? value).join(", ");
}

function isSame(left: readonly string[], right: readonly string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

export function diffViewQuery(input: {
  before: ViewQueryFormValues;
  after: ViewQueryFormValues;
  tables: readonly Pick<CatalogTable, "id" | "display_name">[];
  definitions: readonly Pick<FieldDefinition, "key" | "label_he">[];
}): ViewQueryChange[] {
  const { before, after } = input;
  const tableNames = new Map(
    input.tables.map((table) => [table.id, table.display_name]),
  );
  const fieldNames = new Map(
    input.definitions.map((field) => [field.key, field.label_he]),
  );
  const sources: ChangeSource[] = [
    {
      label: formCopy.alias,
      before: [before.alias.trim()],
      after: [after.alias.trim()],
    },
    {
      label: formCopy.description,
      before: [before.description.trim()],
      after: [after.description.trim()],
    },
    {
      label: formCopy.tables,
      before: before.table_ids,
      after: after.table_ids,
      names: tableNames,
    },
    {
      label: formCopy.selectedFields,
      before: before.field_keys,
      after: after.field_keys,
      names: fieldNames,
    },
    {
      label: formCopy.geometry,
      before: [before.geometry_field_key],
      after: [after.geometry_field_key],
      names: fieldNames,
    },
    {
      label: formCopy.sql,
      before: [before.sql_text],
      after: [after.sql_text],
      isCode: true,
    },
  ];
  return sources
    .filter((source) => !isSame(source.before, source.after))
    .map((source) => ({
      label: source.label,
      before: display(source.before, source.names),
      after: display(source.after, source.names),
      isCode: source.isCode === true,
    }));
}
