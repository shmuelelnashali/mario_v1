import "server-only";

import type { DataType, SaveCatalogViewBody } from "../schemas";
import { isViewFieldUsable, REQUIRED_VIEW_FIELD_KEYS } from "./views-fields";

const NAME_CHARSET = /^[A-Z][A-Z0-9_]*$/;
const VIEW_SUFFIX = "_VIEW";
const CREATE_VIEW_PREFIX = /^\s*CREATE\s+VIEW\s+/i;
const IDENTIFIER = String.raw`(?:"(?:[^"]|"")+"|[A-Za-z][A-Za-z0-9_$#]*)`;
const VIEW_OBJECT = new RegExp(
  String.raw`^(?:${IDENTIFIER}\s*\.\s*)?(${IDENTIFIER})(?=\s|\(|$)`,
);

type ViewSaveIssue = { path: string; message: string };

export type ViewSaveField = {
  key: string;
  physicalName: string;
  dataType: DataType;
};

/** Unquoted Oracle identifiers fold to upper case; quoted ones keep their case. */
function identifierValue(identifier: string): string {
  return identifier.startsWith('"')
    ? identifier.slice(1, -1).replaceAll('""', '"')
    : identifier.toUpperCase();
}

function nameIssue(name: string): ViewSaveIssue | null {
  if (!NAME_CHARSET.test(name)) {
    return { path: "name", message: "name_invalid" };
  }
  if (!name.endsWith(VIEW_SUFFIX)) {
    return { path: "name", message: "name_suffix" };
  }
  return null;
}

function sqlIssue(name: string, sqlText: string): ViewSaveIssue | null {
  const prefix = CREATE_VIEW_PREFIX.exec(sqlText);
  if (!prefix) {
    return { path: "sql_text", message: "sql_not_create_view" };
  }
  const object = VIEW_OBJECT.exec(sqlText.slice(prefix[0].length));
  if (!object?.[1] || identifierValue(object[1]) !== name) {
    return { path: "sql_text", message: "sql_name_mismatch" };
  }
  return null;
}

function hasDuplicates(values: readonly string[]): boolean {
  return new Set(values).size !== values.length;
}

function fieldIssues(
  body: SaveCatalogViewBody,
  available: readonly ViewSaveField[],
): ViewSaveIssue[] {
  const selected = available.filter(
    (field) => isViewFieldUsable(field) && body.field_keys.includes(field.key),
  );
  const selectedKeys = new Set(selected.map((field) => field.key));
  const issues: ViewSaveIssue[] = [];
  if (
    hasDuplicates(body.field_keys) ||
    body.field_keys.some((key) => !selectedKeys.has(key))
  ) {
    issues.push({ path: "field_keys", message: "field_unavailable" });
  } else if (
    !REQUIRED_VIEW_FIELD_KEYS.every((required) => selectedKeys.has(required))
  ) {
    issues.push({ path: "field_keys", message: "required_fields" });
  }
  const hasGeometry = selected.some(
    (field) =>
      field.key === body.geometry_field_key && field.dataType === "wkt",
  );
  if (!hasGeometry) {
    issues.push({ path: "geometry_field_key", message: "geometry_invalid" });
  }
  return issues;
}

/**
 * Checks a VIEW version before it is stored. Issue messages are stable codes
 * that the client maps to user-facing text.
 */
export function validateViewSave(input: {
  body: SaveCatalogViewBody;
  activeTableIds: readonly string[];
  availableFields: readonly ViewSaveField[];
}): ViewSaveIssue[] {
  const { body } = input;
  const issues = [nameIssue(body.name), sqlIssue(body.name, body.sql_text)];
  if (body.alias.trim() === "") {
    issues.push({ path: "alias", message: "alias_required" });
  }
  if (
    hasDuplicates(body.table_ids) ||
    body.table_ids.some((id) => !input.activeTableIds.includes(id))
  ) {
    issues.push({ path: "table_ids", message: "table_unavailable" });
  }
  return [
    ...issues.filter((issue) => issue !== null),
    ...fieldIssues(body, input.availableFields),
  ];
}
