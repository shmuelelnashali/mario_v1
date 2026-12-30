"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";

import {
  editCatalogFormSchema,
  type EditCatalogFormValues,
} from "../model/edit-catalog-schema";
import {
  applyCatalogsError,
  invalidateCatalogsOnStale,
  useUpdateCatalog,
  type Catalog,
} from "@/entities/catalog";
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";

type EditCatalogDialogProps = {
  catalog: Catalog;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function toDefaults(catalog: Catalog): EditCatalogFormValues {
  return {
    key: catalog.key,
    alias: catalog.alias,
    display_name: catalog.display_name,
    description: catalog.description ?? "",
  };
}

export function EditCatalogDialog({
  catalog,
  open,
  onOpenChange,
}: EditCatalogDialogProps) {
  const queryClient = useQueryClient();
  const updateMutation = useUpdateCatalog(catalog.id);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<EditCatalogFormValues>({
    resolver: zodResolver(editCatalogFormSchema),
    defaultValues: toDefaults(catalog),
  });

  async function submit(values: EditCatalogFormValues) {
    setFormError(null);
    try {
      await updateMutation.mutateAsync({
        body: {
          alias: values.alias,
          display_name: values.display_name,
          description: values.description === "" ? null : values.description,
        },
        rowVersion: catalog.row_version,
      });
      onOpenChange(false);
    } catch (error) {
      const message = applyCatalogsError({
        error,
        setError: form.setError,
        fieldMap: {
          key: "key",
          alias: "alias",
          display_name: "display_name",
          description: "description",
        },
        conflictField: "key",
      });
      setFormError(message);
      invalidateCatalogsOnStale(queryClient, error);
    }
  }

  const isSubmitting = form.formState.isSubmitting;

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          form.reset(toDefaults(catalog));
          setFormError(null);
        }
        onOpenChange(nextOpen);
      }}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{copy.catalogs.edit.title}</DialogTitle>
          <DialogDescription>
            {copy.catalogs.edit.description}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => void form.handleSubmit(submit)(event)}
          >
            <FormField
              control={form.control}
              name="key"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy.catalogs.form.key}</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" dir="ltr" disabled />
                  </FormControl>
                  <FormDescription>
                    {copy.catalogs.form.keyLocked}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="alias"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy.catalogs.form.alias}</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" dir="ltr" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="display_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy.catalogs.form.displayName}</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy.catalogs.form.description}</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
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
                {isSubmitting ? copy.common.saving : copy.catalogs.edit.submit}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
