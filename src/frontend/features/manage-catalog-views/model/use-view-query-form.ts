"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import { useViewQueryGenerate } from "./use-view-query-generate";
import { useViewQuerySave } from "./use-view-query-save";
import { collectQueryFields } from "./view-query-fields";
import {
  applyViewQueryFieldKeys,
  applyViewQueryTableIds,
  revalidateViewQueryErrors,
  type ViewQueryEditContext,
} from "./view-query-form-edits";
import { keepAvailableSelections } from "./view-query-save";
import {
  toViewQueryFormValues,
  viewQueryFormSchema,
  type ViewQueryFormValues,
} from "./view-query-schema";
import type { CatalogTable } from "@/entities/catalog";
import type {
  CatalogView,
  CatalogViewVersion,
  FieldDefinition,
  TableField,
} from "@/entities/standard";

export type ViewQueryFormInput = {
  catalogId: string;
  view?: CatalogView;
  version?: CatalogViewVersion;
  existingNames: readonly string[];
  /** Includes archived tables, which are named in the change review. */
  tables: readonly CatalogTable[];
  tableFields: readonly TableField[];
  definitions: readonly FieldDefinition[];
  onSaved: (viewId: string) => void;
};

export function useViewQueryForm(input: ViewQueryFormInput) {
  const { catalogId, view, version, existingNames, tables } = input;
  const fieldsFor = (tableIds: readonly string[]) =>
    collectQueryFields({
      tableIds,
      tableFields: input.tableFields,
      definitions: input.definitions,
    });
  const activeTables = tables.filter((table) => table.is_active);
  const currentName = view?.name;
  const form = useForm<ViewQueryFormValues>({
    resolver: (values, context, options) =>
      zodResolver(
        viewQueryFormSchema({
          fields: fieldsFor(values.table_ids),
          existingNames,
          currentName,
        }),
      )(values, context, options),
    defaultValues: keepAvailableSelections(
      toViewQueryFormValues(view, version),
      {
        tableIds: activeTables.map((table) => table.id),
        fieldsFor,
      },
    ),
  });
  const tableIds = useWatch({ control: form.control, name: "table_ids" });
  const { errors, isSubmitted, isSubmitting } = form.formState;
  const generate = useViewQueryGenerate(catalogId);
  const save = useViewQuerySave({
    catalogId,
    form,
    isEdit: view !== undefined,
    onSaved: input.onSaved,
  });
  const edits: ViewQueryEditContext = {
    form,
    fieldsFor,
    existingNames,
    currentName,
    hasErrors: Object.keys(errors).length > 0,
    isSubmitted,
    onEdited: generate.clearError,
  };
  const isSaving = isSubmitting || save.isSaving;

  return {
    form,
    errors,
    fields: fieldsFor(tableIds),
    activeTables,
    edits,
    generate,
    save,
    isSaving,
    isBusy: isSaving || generate.isGenerating,
    onEdited: () => revalidateViewQueryErrors(edits),
    onTableIdsChange: (next: string[]) => applyViewQueryTableIds(edits, next),
    onFieldKeysChange: (next: string[]) => applyViewQueryFieldKeys(edits, next),
  };
}
