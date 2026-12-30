"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { valueFormSchema, type ValueFormValues } from "../model/value-schema";
import {
  applyStandardError,
  invalidateStandardOnStale,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";

const valuesCopy = copy.standard.editor.values;

type ValueFormProps = {
  catalogId: string;
  initial?: ValueFormValues;
  submitLabel: string;
  pendingLabel: string;
  onSubmit: (values: ValueFormValues) => Promise<unknown>;
  /** Called after a successful submit (reset / close). */
  onDone: () => void;
  onCancel?: () => void;
};

/** Code + label form used to add a value and to edit one inline. */
export function ValueForm({
  catalogId,
  initial = { code: "", label_he: "" },
  submitLabel,
  pendingLabel,
  onSubmit,
  onDone,
  onCancel,
}: ValueFormProps) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ValueFormValues>({
    resolver: zodResolver(valueFormSchema),
    defaultValues: initial,
  });

  async function submit(values: ValueFormValues) {
    setFormError(null);
    try {
      await onSubmit(values);
      form.reset({ code: "", label_he: "" });
      onDone();
    } catch (error) {
      setFormError(
        applyStandardError({
          error,
          setError: form.setError,
          fieldMap: { code: "code", label_he: "label_he" },
          conflictField: "code",
        }),
      );
      invalidateStandardOnStale(queryClient, error, catalogId);
    }
  }

  return (
    <Form {...form}>
      <form
        className="flex flex-wrap items-start gap-2"
        onSubmit={(event) => void form.handleSubmit(submit)(event)}
      >
        <FormField
          control={form.control}
          name="code"
          render={({ field }) => (
            <FormItem className="w-40">
              <FormLabel>{valuesCopy.code}</FormLabel>
              <FormControl>
                <Input {...field} autoComplete="off" dir="ltr" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="label_he"
          render={({ field }) => (
            <FormItem className="min-w-40 flex-1">
              <FormLabel>{valuesCopy.label}</FormLabel>
              <FormControl>
                <Input {...field} autoComplete="off" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex items-end gap-2 self-end">
          <Button
            disabled={form.formState.isSubmitting}
            size="sm"
            type="submit"
          >
            {form.formState.isSubmitting ? pendingLabel : submitLabel}
          </Button>
          {onCancel ? (
            <Button
              onClick={onCancel}
              size="sm"
              type="button"
              variant="outline"
            >
              {valuesCopy.cancel}
            </Button>
          ) : null}
        </div>
        {formError ? (
          <p className="text-destructive w-full text-sm" role="alert">
            {formError}
          </p>
        ) : null}
      </form>
    </Form>
  );
}
