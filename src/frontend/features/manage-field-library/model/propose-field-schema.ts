import { z } from "zod";

import { copy } from "@/shared/copy";
import { isValidFieldKey } from "@/shared/lib/field-key";

export const proposeFieldFormSchema = z.object({
  proposed_for_catalog_id: z
    .string()
    .min(1, copy.standard.library.propose.catalogRequired),
  key: z
    .string()
    .trim()
    .min(1, copy.standard.library.form.keyRequired)
    .refine(isValidFieldKey, copy.standard.library.form.keyInvalid),
  label_he: z
    .string()
    .trim()
    .min(1, copy.standard.library.form.labelRequired)
    .max(200, copy.standard.library.form.labelTooLong),
  description: z
    .string()
    .trim()
    .max(2000, copy.standard.library.form.descriptionTooLong),
  notes: z.string().trim().max(2000, copy.standard.library.form.notesTooLong),
});

export type ProposeFieldFormValues = z.infer<typeof proposeFieldFormSchema>;

export function toCreateFieldBody(values: ProposeFieldFormValues) {
  return {
    key: values.key,
    label_he: values.label_he,
    description: values.description === "" ? null : values.description,
    notes: values.notes === "" ? null : values.notes,
    proposed_for_catalog_id: values.proposed_for_catalog_id,
  };
}
