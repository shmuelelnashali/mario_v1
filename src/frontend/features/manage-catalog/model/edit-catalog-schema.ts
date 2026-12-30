import { z } from "zod";

import { copy } from "@/shared/copy";
import { isValidFieldKey } from "@/shared/lib/field-key";

export const editCatalogFormSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1, copy.catalogs.form.keyRequired)
    .refine(isValidFieldKey, copy.catalogs.form.keyInvalid),
  alias: z
    .string()
    .trim()
    .min(1, copy.catalogs.form.aliasRequired)
    .max(200, copy.catalogs.form.aliasTooLong),
  display_name: z
    .string()
    .trim()
    .min(1, copy.catalogs.form.displayNameRequired)
    .max(200, copy.catalogs.form.displayNameTooLong),
  description: z
    .string()
    .trim()
    .max(2000, copy.catalogs.form.descriptionTooLong),
});

export type EditCatalogFormValues = z.infer<typeof editCatalogFormSchema>;
