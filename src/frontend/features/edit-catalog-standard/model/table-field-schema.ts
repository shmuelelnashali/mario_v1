import { z } from "zod";

import { copy } from "@/shared/copy";
import { isValidFieldKey } from "@/shared/lib/field-key";
import { zCreateTableFieldBody } from "@/shared/api/generated/zod.gen";

/** Longest physical name (same limit as the server). */
const PHYSICAL_NAME_MAX = 25;

const tableFieldFormSchema = z.object({
  data_type: zCreateTableFieldBody.shape.data_type,
  fill_mode: zCreateTableFieldBody.shape.fill_mode.unwrap(),
  /** "" = no parent. */
  parent_field_id: z.string(),
  /** "" = default to the library key. */
  physical_name: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || isValidFieldKey(value),
      copy.standard.editor.form.physicalNameInvalid,
    ),
});

/** A longer name the field already has may stay; a new one may not be longer. */
export function tableFieldFormSchemaFor(currentName = "") {
  return tableFieldFormSchema.refine(
    ({ physical_name: name }) =>
      name === currentName || name.length <= PHYSICAL_NAME_MAX,
    {
      path: ["physical_name"],
      message: copy.standard.editor.form.physicalNameTooLong,
    },
  );
}

export type TableFieldFormValues = z.infer<typeof tableFieldFormSchema>;

/** Patch body for fields that changed; `parent_field_id: null` clears the parent. */
export function toParentFieldId(value: string): string | null {
  return value === "" ? null : value;
}
