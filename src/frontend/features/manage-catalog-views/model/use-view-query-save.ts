"use client";

import { useEffect, useState } from "react";
import type { UseFormReturn } from "react-hook-form";

import {
  applyViewQuerySaveError,
  toSaveCatalogViewBody,
} from "./view-query-save";
import type { ViewQueryFormValues } from "./view-query-schema";
import { unexpectedTraceId, useSaveCatalogView } from "@/entities/standard";

type UseViewQuerySaveOptions = {
  catalogId: string;
  form: UseFormReturn<ViewQueryFormValues>;
  isEdit: boolean;
  onSaved: (viewId: string) => void;
};

/** Edits wait for the user to review the changes before a new version is stored. */
export function useViewQuerySave({
  catalogId,
  form,
  isEdit,
  onSaved,
}: UseViewQuerySaveOptions) {
  const save = useSaveCatalogView(catalogId);
  const [pending, setPending] = useState<ViewQueryFormValues | null>(null);
  const [failedField, setFailedField] = useState<{
    name: keyof ViewQueryFormValues;
  } | null>(null);

  // The inputs are disabled while saving, so focus waits for them to unlock.
  const { setFocus } = form;
  useEffect(() => {
    if (failedField) {
      setFocus(failedField.name);
    }
  }, [failedField, setFocus]);

  async function persist(values: ViewQueryFormValues) {
    try {
      const saved = await save.mutateAsync(toSaveCatalogViewBody(values));
      onSaved(saved.id);
    } catch (error) {
      const name = applyViewQuerySaveError(form, error);
      setFailedField(name ? { name } : null);
    }
  }

  async function submit(values: ViewQueryFormValues) {
    if (isEdit) {
      setPending(values);
      return;
    }
    await persist(values);
  }

  async function confirm(values: ViewQueryFormValues) {
    await persist(values);
    // Closing on failure exposes the errors mapped onto the form fields.
    setPending(null);
  }

  return {
    submit,
    pending,
    confirm,
    cancel: () => setPending(null),
    isSaving: save.isPending,
    errorTraceId: unexpectedTraceId(save.error),
  };
}
