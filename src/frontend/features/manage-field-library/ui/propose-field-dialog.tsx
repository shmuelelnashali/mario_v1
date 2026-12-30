"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";

import {
  proposeFieldFormSchema,
  toCreateFieldBody,
  type ProposeFieldFormValues,
} from "../model/propose-field-schema";
import {
  applyFieldsError,
  invalidateFieldsOnStale,
  useCreateFieldDefinition,
} from "@/entities/standard";
import type { Catalog } from "@/entities/catalog";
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
import { NativeSelect } from "@/shared/ui/native-select";
import { Textarea } from "@/shared/ui/textarea";

type ProposeFieldDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalogs: Catalog[];
  onCreated?: (fieldId: string) => void;
};

export function ProposeFieldDialog({
  open,
  onOpenChange,
  catalogs,
  onCreated,
}: ProposeFieldDialogProps) {
  const queryClient = useQueryClient();
  const createMutation = useCreateFieldDefinition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProposeFieldFormValues>({
    resolver: zodResolver(proposeFieldFormSchema),
    defaultValues: {
      proposed_for_catalog_id: catalogs[0]?.id ?? "",
      key: "",
      label_he: "",
      description: "",
      notes: "",
    },
  });

  async function submit(values: ProposeFieldFormValues) {
    setFormError(null);
    try {
      const field = await createMutation.mutateAsync(toCreateFieldBody(values));
      onOpenChange(false);
      form.reset({
        proposed_for_catalog_id: catalogs[0]?.id ?? "",
        key: "",
        label_he: "",
        description: "",
        notes: "",
      });
      onCreated?.(field.id);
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
            proposed_for_catalog_id: "proposed_for_catalog_id",
          },
          conflictField: "key",
        }),
      );
      invalidateFieldsOnStale(queryClient, error);
    }
  }

  const isSubmitting = form.formState.isSubmitting;

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          form.reset({
            proposed_for_catalog_id: catalogs[0]?.id ?? "",
            key: "",
            label_he: "",
            description: "",
            notes: "",
          });
          setFormError(null);
        }
        onOpenChange(nextOpen);
      }}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{copy.standard.library.propose.title}</DialogTitle>
          <DialogDescription>
            {copy.standard.library.propose.description}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => void form.handleSubmit(submit)(event)}
          >
            <FormField
              control={form.control}
              name="proposed_for_catalog_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy.standard.library.propose.catalog}</FormLabel>
                  <FormControl>
                    <NativeSelect {...field}>
                      {catalogs.map((catalog) => (
                        <option key={catalog.id} value={catalog.id}>
                          {catalog.display_name}
                        </option>
                      ))}
                    </NativeSelect>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="key"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy.standard.library.key}</FormLabel>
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
                <FormItem>
                  <FormLabel>{copy.standard.library.labelHe}</FormLabel>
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
                  <FormLabel>{copy.standard.library.description}</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy.standard.library.notes}</FormLabel>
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
                {isSubmitting
                  ? copy.common.creating
                  : copy.standard.library.propose.submit}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
