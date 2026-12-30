"use client";

import type { UseFormReturn } from "react-hook-form";
import { useWatch } from "react-hook-form";

import type { ViewQueryField } from "../model/view-query-fields";
import type { ViewQueryFormValues } from "../model/view-query-schema";
import { isGeometryField } from "@/entities/standard";
import { copy } from "@/shared/copy";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { NativeSelect } from "@/shared/ui/native-select";
import { Textarea } from "@/shared/ui/textarea";

const formCopy = copy.catalogs.views.form;

type ViewQueryGeometrySqlFieldsProps = {
  form: UseFormReturn<ViewQueryFormValues>;
  fields: readonly ViewQueryField[];
  onEdited: () => void;
};

/** SQL text stays editable after generate. Running it against SDE stays open. */
export function ViewQueryGeometrySqlFields({
  form,
  fields,
  onEdited,
}: ViewQueryGeometrySqlFieldsProps) {
  const selectedKeys = useWatch({ control: form.control, name: "field_keys" });
  const geometryFields = fields.filter(
    (field) => selectedKeys.includes(field.key) && isGeometryField(field),
  );

  return (
    <>
      <FormField
        control={form.control}
        name="geometry_field_key"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{formCopy.geometry}</FormLabel>
            <FormControl>
              <NativeSelect
                {...field}
                onChange={(event) => {
                  field.onChange(event);
                  onEdited();
                }}
              >
                <option value="">{formCopy.geometryPlaceholder}</option>
                {geometryFields.map((item) => (
                  <option key={item.key} value={item.key}>
                    {formCopy.fieldLabel
                      .replace("{key}", () => item.key)
                      .replace("{label}", () => item.label)}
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
        name="sql_text"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{formCopy.sql}</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                dir="ltr"
                onChange={(event) => {
                  field.onChange(event);
                  onEdited();
                }}
                rows={6}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
