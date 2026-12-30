"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";

import {
  catalogTableFormSchemaFor,
  toCatalogTableBody,
  toCatalogTableFormValues,
  type CatalogTableFormValues,
} from "../model/catalog-table-schema";
import {
  applyCatalogsError,
  invalidateCatalogsOnStale,
  type CatalogTable,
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

type CatalogTableBody = ReturnType<typeof toCatalogTableBody>;

type CatalogTableFormProps = {
  table?: CatalogTable;
  submitLabel: string;
  submittingLabel: string;
  onSubmit: (body: CatalogTableBody) => Promise<unknown>;
  onDone: () => void;
};

function CatalogTableForm({
  table,
  submitLabel,
  submittingLabel,
  onSubmit,
  onDone,
}: CatalogTableFormProps) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CatalogTableFormValues>({
    resolver: zodResolver(catalogTableFormSchemaFor(table)),
    defaultValues: toCatalogTableFormValues(table),
  });

  async function submit(values: CatalogTableFormValues) {
    setFormError(null);
    try {
      await onSubmit(toCatalogTableBody(values));
      onDone();
    } catch (error) {
      setFormError(
        applyCatalogsError({
          error,
          setError: form.setError,
          fieldMap: {
            key: "key",
            alias: "alias",
            display_name: "display_name",
            description: "description",
            sde_owner: "sde_owner",
            sde_password: "sde_password",
          },
          conflictField: "key",
        }),
      );
      invalidateCatalogsOnStale(queryClient, error);
    }
  }

  const isSubmitting = form.formState.isSubmitting;

  return (
    <Form {...form}>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          void form.handleSubmit(submit)(event);
        }}
      >
        <FormField
          control={form.control}
          name="key"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{copy.catalogs.tables.form.key}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  autoComplete="off"
                  dir="ltr"
                  disabled={Boolean(table)}
                />
              </FormControl>
              <FormDescription>
                {table
                  ? copy.catalogs.form.keyLocked
                  : copy.catalogs.form.keyHint}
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
              <FormLabel>{copy.catalogs.tables.form.alias}</FormLabel>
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
              <FormLabel>{copy.catalogs.tables.form.displayName}</FormLabel>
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
              <FormLabel>{copy.catalogs.tables.form.description}</FormLabel>
              <FormControl>
                <Textarea {...field} rows={3} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="sde_owner"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{copy.catalogs.tables.form.sdeOwner}</FormLabel>
              <FormControl>
                <Input {...field} autoComplete="off" dir="ltr" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="sde_password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{copy.catalogs.tables.form.sdePassword}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  autoComplete="new-password"
                  dir="ltr"
                  type="password"
                />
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
            onClick={onDone}
            type="button"
            variant="outline"
          >
            {copy.common.cancel}
          </Button>
          <Button disabled={isSubmitting} type="submit">
            {isSubmitting ? submittingLabel : submitLabel}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

type CatalogTableFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  table?: CatalogTable;
  submitLabel: string;
  submittingLabel: string;
  onSubmit: (body: CatalogTableBody) => Promise<unknown>;
};

export function CatalogTableFormDialog({
  open,
  onOpenChange,
  title,
  description,
  table,
  submitLabel,
  submittingLabel,
  onSubmit,
}: CatalogTableFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so the form always starts from fresh defaults. */}
        <CatalogTableForm
          onDone={() => onOpenChange(false)}
          onSubmit={onSubmit}
          submitLabel={submitLabel}
          submittingLabel={submittingLabel}
          table={table}
        />
      </DialogContent>
    </Dialog>
  );
}
