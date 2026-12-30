"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";

import {
  editFieldFormSchema,
  toPatchFieldBody,
  type EditFieldFormValues,
} from "../model/edit-field-schema";
import {
  applyFieldsError,
  invalidateFieldsOnStale,
  useResubmitFieldDefinition,
  useUpdateFieldDefinition,
  type FieldDefinition,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";

type EditFieldDialogProps = {
  field: FieldDefinition;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When true, patch then resubmit (rejected → proposed). */
  resubmit?: boolean;
};

export function EditFieldDialog({
  field,
  open,
  onOpenChange,
  resubmit = false,
}: EditFieldDialogProps) {
  const queryClient = useQueryClient();
  const updateMutation = useUpdateFieldDefinition(field.id);
  const resubmitMutation = useResubmitFieldDefinition(field.id);
  const [formError, setFormError] = useState<string | null>(null);
  const [rowVersion, setRowVersion] = useState(field.row_version);
  const [versionBaseline, setVersionBaseline] = useState(field.row_version);
  // Keep If-Match in sync when a 412 invalidate refreshes the parent field.
  if (field.row_version !== versionBaseline) {
    setVersionBaseline(field.row_version);
    setRowVersion(field.row_version);
  }
  const form = useForm<EditFieldFormValues>({
    resolver: zodResolver(editFieldFormSchema),
    defaultValues: {
      key: field.key,
      label_he: field.label_he,
      description: field.description ?? "",
      notes: field.notes ?? "",
    },
  });

  async function submit(values: EditFieldFormValues) {
    setFormError(null);
    try {
      const patched = await updateMutation.mutateAsync({
        body: toPatchFieldBody(values),
        rowVersion,
      });
      setRowVersion(patched.row_version);
      if (resubmit) {
        const resubmitted = await resubmitMutation.mutateAsync({
          rowVersion: patched.row_version,
        });
        setRowVersion(resubmitted.row_version);
      }
      onOpenChange(false);
    } catch (error) {
      setFormError(
        applyFieldsError({
          error,
          setError: form.setError,
          fieldMap: {
            key: "key",
            label_he: "label_he",
            description: "description",
            notes: "notes",
          },
          conflictField: "key",
        }),
      );
      invalidateFieldsOnStale(queryClient, error);
    }
  }

  const isSubmitting = form.formState.isSubmitting;
  const titles = resubmit
    ? copy.standard.library.resubmit
    : copy.standard.library.edit;

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          form.reset({
            key: field.key,
            label_he: field.label_he,
            description: field.description ?? "",
            notes: field.notes ?? "",
          });
          setRowVersion(field.row_version);
          setFormError(null);
        }
        onOpenChange(nextOpen);
      }}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titles.title}</DialogTitle>
          <DialogDescription>{titles.description}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => void form.handleSubmit(submit)(event)}
          >
            <FormField
              control={form.control}
              name="key"
              render={({ field: formField }) => (
                <FormItem>
                  <FormLabel>{copy.standard.library.key}</FormLabel>
                  <FormControl>
                    <Input {...formField} autoComplete="off" dir="ltr" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="label_he"
              render={({ field: formField }) => (
                <FormItem>
                  <FormLabel>{copy.standard.library.labelHe}</FormLabel>
                  <FormControl>
                    <Input {...formField} autoComplete="off" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field: formField }) => (
                <FormItem>
                  <FormLabel>{copy.standard.library.description}</FormLabel>
                  <FormControl>
                    <Textarea {...formField} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="notes"
              render={({ field: formField }) => (
                <FormItem>
                  <FormLabel>{copy.standard.library.notes}</FormLabel>
                  <FormControl>
                    <Textarea {...formField} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {formError ? (
              <p className="text-destructive text-sm" role="alert">
                {formError}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
                type="button"
                variant="outline"
              >
                {copy.common.cancel}
              </Button>
              <Button disabled={isSubmitting} type="submit">
                {isSubmitting ? copy.common.saving : titles.submit}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
