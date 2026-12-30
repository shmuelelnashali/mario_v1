"use client";

import type { UseFormReturn } from "react-hook-form";

import type { ViewQueryFormValues } from "../model/view-query-schema";
import { copy } from "@/shared/copy";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";

const formCopy = copy.catalogs.views.form;

type ViewQueryIdentityFieldsProps = {
  form: UseFormReturn<ViewQueryFormValues>;
  isNameLocked: boolean;
  onEdited: () => void;
};

export function ViewQueryIdentityFields({
  form,
  isNameLocked,
  onEdited,
}: ViewQueryIdentityFieldsProps) {
  return (
    <>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{formCopy.name}</FormLabel>
            <FormControl>
              <Input
                {...field}
                autoComplete="off"
                dir="ltr"
                disabled={isNameLocked}
                onChange={(event) => {
                  field.onChange(event);
                  onEdited();
                }}
              />
            </FormControl>
            {isNameLocked ? (
              <FormDescription>{formCopy.nameLocked}</FormDescription>
            ) : null}
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="alias"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{formCopy.alias}</FormLabel>
            <FormControl>
              <Input
                {...field}
                autoComplete="off"
                onChange={(event) => {
                  field.onChange(event);
                  onEdited();
                }}
              />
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
            <FormLabel>{formCopy.description}</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                onChange={(event) => {
                  field.onChange(event);
                  onEdited();
                }}
                rows={2}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
