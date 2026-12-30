"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import {
  createCatalogFormSchema,
  toCreateCatalogBody,
  type CreateCatalogFormValues,
} from "../model/create-catalog-schema";
import { applyCatalogsError, useCreateCatalog } from "@/entities/catalog";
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

type CreateCatalogDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const emptyValues: CreateCatalogFormValues = {
  key: "",
  alias: "",
  display_name: "",
  description: "",
};

export function CreateCatalogDialog({
  open,
  onOpenChange,
}: CreateCatalogDialogProps) {
  const router = useRouter();
  const createMutation = useCreateCatalog();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CreateCatalogFormValues>({
    resolver: zodResolver(createCatalogFormSchema),
    defaultValues: emptyValues,
  });

  async function submit(values: CreateCatalogFormValues) {
    setFormError(null);
    try {
      const catalog = await createMutation.mutateAsync(
        toCreateCatalogBody(values),
      );
      onOpenChange(false);
      form.reset(emptyValues);
      router.push(`/catalogs/${catalog.id}`);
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
          },
          conflictField: "key",
        }),
      );
    }
  }

  const isSubmitting = form.formState.isSubmitting;

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          form.reset(emptyValues);
          setFormError(null);
        }
        onOpenChange(nextOpen);
      }}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{copy.catalogs.create.title}</DialogTitle>
          <DialogDescription>
            {copy.catalogs.create.description}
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
                    <Input {...field} autoComplete="off" dir="ltr" />
                  </FormControl>
                  <FormDescription>
                    {copy.catalogs.form.keyHint}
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
                {isSubmitting
                  ? copy.common.creating
                  : copy.catalogs.create.submit}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
