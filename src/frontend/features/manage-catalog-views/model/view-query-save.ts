import type { UseFormReturn } from "react-hook-form";

import {
  nextGeometryKey,
  pruneFieldKeys,
  type ViewQueryField,
} from "./view-query-fields";
import type { ViewQueryFormValues } from "./view-query-schema";
import { applyStandardError, StandardApiError } from "@/entities/standard";
import { copy } from "@/shared/copy";

const formCopy = copy.catalogs.views.form;

type FormField = keyof ViewQueryFormValues;

const FIELD_MAP: Record<FormField, FormField> = {
  name: "name",
  alias: "alias",
  description: "description",
  table_ids: "table_ids",
  field_keys: "field_keys",
  geometry_field_key: "geometry_field_key",
  sql_text: "sql_text",
};

const ISSUE_MESSAGES = new Map<string, string>([
  ["name_invalid", formCopy.nameInvalid],
  ["name_suffix", formCopy.nameSuffix],
  ["alias_required", formCopy.aliasRequired],
  ["sql_not_create_view", formCopy.sqlNotCreateView],
  ["sql_name_mismatch", formCopy.sqlNameMismatch],
  ["table_unavailable", formCopy.tableUnavailable],
  ["field_unavailable", formCopy.fieldUnavailable],
  ["required_fields", formCopy.requiredFields],
  ["geometry_invalid", formCopy.geometryRequired],
]);

function isFormField(path: string): path is FormField {
  return Object.hasOwn(FIELD_MAP, path);
}

/** Drops tables and fields that no longer exist, since the form cannot show them. */
export function keepAvailableSelections(
  values: ViewQueryFormValues,
  input: {
    tableIds: readonly string[];
    fieldsFor: (tableIds: readonly string[]) => readonly ViewQueryField[];
  },
): ViewQueryFormValues {
  const tableIds = values.table_ids.filter((id) => input.tableIds.includes(id));
  const fields = input.fieldsFor(tableIds);
  const fieldKeys = pruneFieldKeys(values.field_keys, fields);
  return {
    ...values,
    table_ids: tableIds,
    field_keys: fieldKeys,
    geometry_field_key: nextGeometryKey(
      values.geometry_field_key,
      fieldKeys,
      fields,
    ),
  };
}

export function toSaveCatalogViewBody(values: ViewQueryFormValues) {
  const description = values.description.trim();
  return {
    ...values,
    name: values.name.trim(),
    alias: values.alias.trim(),
    description: description === "" ? null : description,
  };
}

/** Maps the failure onto the form and returns the first field it marked. */
export function applyViewQuerySaveError(
  form: UseFormReturn<ViewQueryFormValues>,
  error: unknown,
): FormField | null {
  const known =
    error instanceof StandardApiError && error.status === 422
      ? error.fieldErrors.flatMap((item) => {
          const message = ISSUE_MESSAGES.get(item.message);
          return message && isFormField(item.path)
            ? [{ field: item.path, message }]
            : [];
        })
      : [];
  const [first] = known;
  if (first) {
    for (const issue of known) {
      form.setError(issue.field, { message: issue.message });
    }
    return first.field;
  }
  const message = applyStandardError<ViewQueryFormValues>({
    error,
    setError: form.setError,
    fieldMap: FIELD_MAP,
    conflictField: "name",
  });
  if (message) {
    form.setError("root", { message });
    return null;
  }
  const fields = Object.keys(FIELD_MAP).filter(isFormField);
  return fields.find((field) => form.getFieldState(field).error) ?? null;
}
