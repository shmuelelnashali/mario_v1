"use client";

import { useState } from "react";

import {
  validateForGenerate,
  type ViewQueryEditContext,
} from "./view-query-form-edits";
import { applyViewQueryFormIssues } from "./view-query-form-issues";
import {
  StandardApiError,
  standardErrorMessage,
  unexpectedTraceId,
  useGenerateCatalogViewSql,
} from "@/entities/standard";
import { copy } from "@/shared/copy";

export function useViewQueryGenerate(catalogId: string) {
  const generate = useGenerateCatalogViewSql(catalogId);
  const [isWarningOpen, setIsWarningOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function run(input: ViewQueryEditContext) {
    setErrorMessage(null);
    const values = input.form.getValues();
    try {
      const generated = await generate.mutateAsync({
        name: values.name.trim(),
        table_ids: values.table_ids,
        field_keys: values.field_keys,
      });
      input.form.setValue("sql_text", generated.sql_text, {
        shouldDirty: true,
      });
      input.form.clearErrors("sql_text");
      setIsWarningOpen(false);
    } catch (error) {
      setErrorMessage(
        error instanceof StandardApiError
          ? standardErrorMessage(error)
          : copy.catalogs.views.form.generateError,
      );
    }
  }

  function start(input: ViewQueryEditContext) {
    setErrorMessage(null);
    const result = validateForGenerate(input);
    if (!result.success) {
      applyViewQueryFormIssues(input.form, result.error.issues, {
        shouldFocus: true,
      });
      return;
    }
    input.form.clearErrors();
    if (input.form.getValues("sql_text").trim() !== "") {
      setIsWarningOpen(true);
      return;
    }
    void run(input);
  }

  function closeWarning() {
    if (!generate.isPending) {
      setIsWarningOpen(false);
      setErrorMessage(null);
    }
  }

  return {
    start,
    run,
    closeWarning,
    clearError: () => setErrorMessage(null),
    errorMessage,
    errorTraceId: errorMessage ? unexpectedTraceId(generate.error) : undefined,
    isWarningOpen,
    isGenerating: generate.isPending,
  };
}
