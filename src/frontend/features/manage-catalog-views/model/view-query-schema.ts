import { z } from "zod";

import {
  hasRequiredViewFields,
  isGeometryCandidate,
  type ViewQueryField,
} from "./view-query-fields";
import {
  isGeometryField,
  viewVersionFieldKeys,
  type CatalogView,
  type CatalogViewVersion,
} from "@/entities/standard";
import { zSaveCatalogViewBody } from "@/shared/api/generated/zod.gen";
import { copy } from "@/shared/copy";

const formCopy = copy.catalogs.views.form;
const NAME_PATTERN = /^[A-Z][A-Z0-9_]*_VIEW$/;
const NAME_CHARSET = /^[A-Z][A-Z0-9_]*$/;
const SAVE_SHAPE = zSaveCatalogViewBody.shape;

type SaveBody = z.infer<typeof zSaveCatalogViewBody>;

/** The save contract, with an empty string standing for no description. */
export type ViewQueryFormValues = Omit<SaveBody, "description"> & {
  description: string;
};

type FormField = keyof ViewQueryFormValues;

// Inputs start empty, so the contract limits are checked in the refinement,
// where they get localized messages.
const TEXT_INPUT = z.string();
const LIST_INPUT = z.array(z.string());
const VIEW_QUERY_VALUES_SCHEMA = zSaveCatalogViewBody.extend({
  name: TEXT_INPUT,
  alias: TEXT_INPUT,
  description: TEXT_INPUT,
  table_ids: LIST_INPUT,
  field_keys: LIST_INPUT,
  geometry_field_key: TEXT_INPUT,
  sql_text: TEXT_INPUT,
}) satisfies z.ZodType<ViewQueryFormValues, ViewQueryFormValues>;

const EMPTY_FORM_VALUES: ViewQueryFormValues = {
  name: "",
  alias: "",
  description: "",
  table_ids: [],
  field_keys: [],
  geometry_field_key: "",
  sql_text: "",
};

type ViewQuerySchemaInput = {
  fields: readonly ViewQueryField[];
  existingNames: readonly string[];
  currentName?: string;
  /** Generation replaces the SQL, so the current text is not checked. */
  shouldCheckSql?: boolean;
};

function nameIssue(name: string): string | null {
  if (name === "") {
    return formCopy.nameRequired;
  }
  if (!NAME_CHARSET.test(name)) {
    return formCopy.nameInvalid;
  }
  if (!NAME_PATTERN.test(name)) {
    return formCopy.nameSuffix;
  }
  return null;
}

function addIssue(ctx: z.RefinementCtx, path: FormField, message: string) {
  ctx.addIssue({ code: "custom", path: [path], message });
}

function refineName(
  values: ViewQueryFormValues,
  ctx: z.RefinementCtx,
  input: ViewQuerySchemaInput,
) {
  const name = values.name.trim();
  const issue = nameIssue(name);
  if (issue) {
    addIssue(ctx, "name", issue);
    return;
  }
  if (input.currentName === undefined && input.existingNames.includes(name)) {
    addIssue(ctx, "name", formCopy.nameTaken);
  }
}

function refineLimits(
  values: ViewQueryFormValues,
  ctx: z.RefinementCtx,
  shouldCheckSql: boolean,
) {
  const texts = [
    ["name", values.name.trim()],
    ["alias", values.alias.trim()],
    ["description", values.description.trim()],
    ["geometry_field_key", values.geometry_field_key],
    ["sql_text", shouldCheckSql ? values.sql_text : ""],
  ] as const;
  for (const [path, value] of texts) {
    if (value !== "" && !SAVE_SHAPE[path].safeParse(value).success) {
      addIssue(ctx, path, formCopy.tooLong);
    }
  }
  for (const path of ["table_ids", "field_keys"] as const) {
    const value = values[path];
    if (value.length > 0 && !SAVE_SHAPE[path].safeParse(value).success) {
      addIssue(ctx, path, formCopy.tooMany);
    }
  }
}

function isGeometrySelectionValid(
  values: ViewQueryFormValues,
  fields: readonly ViewQueryField[],
): boolean {
  const geometry = values.geometry_field_key;
  return (
    geometry !== "" &&
    values.field_keys.includes(geometry) &&
    isGeometryCandidate(geometry, fields)
  );
}

function geometryIssue(
  values: ViewQueryFormValues,
  fields: readonly ViewQueryField[],
): string {
  if (values.table_ids.length === 0) {
    return formCopy.geometryRequired;
  }
  const candidates = fields.filter(isGeometryField);
  if (candidates.length === 0) {
    return formCopy.geometryMissingInTables;
  }
  if (!candidates.some((field) => values.field_keys.includes(field.key))) {
    return formCopy.geometryNotSelected.replace("{fields}", () =>
      candidates.map((field) => field.label).join(", "),
    );
  }
  return formCopy.geometryRequired;
}

function refineRequiredContent(
  values: ViewQueryFormValues,
  ctx: z.RefinementCtx,
  input: { fields: readonly ViewQueryField[]; shouldCheckSql: boolean },
) {
  if (values.alias.trim() === "") {
    addIssue(ctx, "alias", formCopy.aliasRequired);
  }
  if (values.table_ids.length === 0) {
    addIssue(ctx, "table_ids", formCopy.tablesRequired);
  }
  if (!hasRequiredViewFields(values.field_keys, input.fields)) {
    addIssue(ctx, "field_keys", formCopy.requiredFields);
  }
  if (!isGeometrySelectionValid(values, input.fields)) {
    addIssue(ctx, "geometry_field_key", geometryIssue(values, input.fields));
  }
  if (input.shouldCheckSql && values.sql_text.trim() === "") {
    addIssue(ctx, "sql_text", formCopy.sqlRequired);
  }
}

export function viewQueryFormSchema(input: ViewQuerySchemaInput) {
  const shouldCheckSql = input.shouldCheckSql !== false;
  return VIEW_QUERY_VALUES_SCHEMA.superRefine((values, ctx) => {
    refineName(values, ctx, input);
    refineLimits(values, ctx, shouldCheckSql);
    refineRequiredContent(values, ctx, {
      fields: input.fields,
      shouldCheckSql,
    });
  });
}

export function toViewQueryFormValues(
  view?: CatalogView,
  version: CatalogViewVersion | undefined = view?.latest_version,
): ViewQueryFormValues {
  if (!view || !version) {
    return EMPTY_FORM_VALUES;
  }
  return {
    name: view.name,
    alias: version.alias,
    description: version.description ?? "",
    table_ids: [...version.table_ids],
    field_keys: viewVersionFieldKeys(version),
    geometry_field_key: version.geometry_field_key,
    sql_text: version.sql_text,
  };
}
