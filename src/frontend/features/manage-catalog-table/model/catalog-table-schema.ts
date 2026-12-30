import { z } from "zod";

import { copy } from "@/shared/copy";
import type { CatalogTable } from "@/entities/catalog";
import { isValidFieldKey } from "@/shared/lib/field-key";

/** Longest key of a new table (same limit as the server). */
const NEW_KEY_MAX = 19;

const catalogTableFormSchema = z.object({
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
  sde_owner: z.string().trim().max(200, copy.catalogs.tables.form.sdeTooLong),
  sde_password: z.string().max(200, copy.catalogs.tables.form.sdeTooLong),
});

/** The key of an existing table is locked, so its length is not checked. */
export function catalogTableFormSchemaFor(table?: CatalogTable) {
  return catalogTableFormSchema.refine(
    ({ key }) => table !== undefined || key.length <= NEW_KEY_MAX,
    { path: ["key"], message: copy.catalogs.tables.form.keyTooLong },
  );
}

export type CatalogTableFormValues = z.infer<typeof catalogTableFormSchema>;

const emptyFormValues: CatalogTableFormValues = {
  key: "",
  alias: "",
  display_name: "",
  description: "",
  sde_owner: "",
  sde_password: "",
};

export function toCatalogTableFormValues(
  table?: CatalogTable,
): CatalogTableFormValues {
  if (!table) {
    return emptyFormValues;
  }
  return {
    key: table.key,
    alias: table.alias,
    display_name: table.display_name,
    description: table.description ?? "",
    sde_owner: table.sde_owner,
    sde_password: table.sde_password,
  };
}

export function toCatalogTableBody(values: CatalogTableFormValues) {
  return {
    key: values.key,
    alias: values.alias,
    display_name: values.display_name,
    description: values.description === "" ? null : values.description,
    sde_owner: values.sde_owner,
    sde_password: values.sde_password,
  };
}
