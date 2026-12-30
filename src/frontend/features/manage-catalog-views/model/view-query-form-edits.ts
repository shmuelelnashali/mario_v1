import type { UseFormReturn } from "react-hook-form";

import {
  nextGeometryKey,
  pruneFieldKeys,
  type ViewQueryField,
} from "./view-query-fields";
import { applyViewQueryFormIssues } from "./view-query-form-issues";
import {
  viewQueryFormSchema,
  type ViewQueryFormValues,
} from "./view-query-schema";

export type ViewQueryEditContext = {
  form: UseFormReturn<ViewQueryFormValues>;
  fieldsFor: (tableIds: readonly string[]) => ViewQueryField[];
  existingNames: readonly string[];
  currentName?: string;
  hasErrors: boolean;
  isSubmitted: boolean;
  onEdited: () => void;
};

export function validateForGenerate(input: ViewQueryEditContext) {
  const values = input.form.getValues();
  return viewQueryFormSchema({
    fields: input.fieldsFor(values.table_ids),
    existingNames: input.existingNames,
    currentName: input.currentName,
    shouldCheckSql: false,
  }).safeParse(values);
}

export function revalidateViewQueryErrors(input: ViewQueryEditContext) {
  input.onEdited();
  if (!input.hasErrors) {
    return;
  }
  if (input.isSubmitted) {
    void input.form.trigger();
    return;
  }
  const result = validateForGenerate(input);
  if (result.success) {
    input.form.clearErrors();
    return;
  }
  applyViewQueryFormIssues(input.form, result.error.issues);
}

function applyFieldKeys(
  input: ViewQueryEditContext,
  fieldKeys: string[],
  fields: readonly ViewQueryField[],
) {
  input.form.setValue("field_keys", fieldKeys, { shouldDirty: true });
  input.form.setValue(
    "geometry_field_key",
    nextGeometryKey(
      input.form.getValues("geometry_field_key"),
      fieldKeys,
      fields,
    ),
    { shouldDirty: true },
  );
  revalidateViewQueryErrors(input);
}

export function applyViewQueryTableIds(
  input: ViewQueryEditContext,
  tableIds: string[],
) {
  const fields = input.fieldsFor(tableIds);
  input.form.setValue("table_ids", tableIds, { shouldDirty: true });
  applyFieldKeys(
    input,
    pruneFieldKeys(input.form.getValues("field_keys"), fields),
    fields,
  );
}

export function applyViewQueryFieldKeys(
  input: ViewQueryEditContext,
  fieldKeys: string[],
) {
  applyFieldKeys(
    input,
    fieldKeys,
    input.fieldsFor(input.form.getValues("table_ids")),
  );
}
