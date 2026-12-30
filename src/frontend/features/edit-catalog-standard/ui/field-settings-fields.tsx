"use client";

import { useWatch, type UseFormReturn } from "react-hook-form";

import type { TableFieldFormValues } from "../model/table-field-schema";
import { copy } from "@/shared/copy";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { NativeSelect } from "@/shared/ui/native-select";

export type ParentOption = { id: string; label: string };

type FieldSettingsFieldsProps = {
  form: UseFormReturn<TableFieldFormValues>;
  /** Fields that may become the parent (no self / descendants — computed by the caller). */
  parentOptions: readonly ParentOption[];
  isDisabled?: boolean;
  /** When set, the fill mode cannot change (field is in a hierarchy chain); shows this hint. */
  fillModeLockedReason?: string;
  /** Placeholder for the physical name: the library key it defaults to. */
  defaultPhysicalName?: string;
};

const formCopy = copy.standard.editor.form;

/** Fill mode, parent field and physical name — shared by the add dialog and the field card. */
export function FieldSettingsFields({
  form,
  parentOptions,
  isDisabled = false,
  fillModeLockedReason,
  defaultPhysicalName,
}: FieldSettingsFieldsProps) {
  const fillMode = useWatch({ control: form.control, name: "fill_mode" });
  const isOptions = fillMode === "options";
  return (
    <>
      <FormField
        control={form.control}
        name="fill_mode"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{formCopy.fillMode}</FormLabel>
            <FormControl>
              <NativeSelect
                {...field}
                disabled={isDisabled || fillModeLockedReason !== undefined}
              >
                <option value="manual">
                  {copy.standard.fields.fillModes.manual}
                </option>
                <option value="options">
                  {copy.standard.fields.fillModes.options}
                </option>
                <option value="raw_column">
                  {copy.standard.fields.fillModes.raw_column}
                </option>
              </NativeSelect>
            </FormControl>
            {fillMode === "raw_column" ? (
              <p className="text-muted-foreground text-xs">
                {copy.standard.fields.rawColumnHint}
              </p>
            ) : null}
            {fillModeLockedReason ? (
              <p className="text-muted-foreground text-xs">
                {fillModeLockedReason}
              </p>
            ) : null}
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="parent_field_id"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{formCopy.parent}</FormLabel>
            <FormControl>
              <NativeSelect {...field} disabled={isDisabled || !isOptions}>
                <option value="">{formCopy.noParent}</option>
                {parentOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </NativeSelect>
            </FormControl>
            {!isOptions ? (
              <p className="text-muted-foreground text-xs">
                {formCopy.parentNeedsOptions}
              </p>
            ) : null}
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="physical_name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{formCopy.physicalName}</FormLabel>
            <FormControl>
              <Input
                {...field}
                autoComplete="off"
                dir="ltr"
                disabled={isDisabled}
                placeholder={defaultPhysicalName}
              />
            </FormControl>
            <p className="text-muted-foreground text-xs">
              {formCopy.physicalNameHint}
            </p>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
