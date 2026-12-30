import {
  collectViewSourceFields,
  isGeometryField,
  REQUIRED_VIEW_FIELD_KEYS,
  type FieldDefinition,
  type TableField,
} from "@/entities/standard";

export type ViewQueryField = {
  key: string;
  label: string;
  physicalName: string;
  dataType: TableField["data_type"];
};

export function hasRequiredViewFields(
  selectedKeys: readonly string[],
  fields: readonly ViewQueryField[],
): boolean {
  return REQUIRED_VIEW_FIELD_KEYS.every(
    (required) =>
      selectedKeys.includes(required) &&
      fields.some((field) => field.key === required),
  );
}

export function isGeometryCandidate(
  fieldKey: string,
  fields: readonly ViewQueryField[],
): boolean {
  return fields.some(
    (field) => field.key === fieldKey && isGeometryField(field),
  );
}

/**
 * Unique field keys from the chosen tables. The same key on two tables is one
 * query column; geometry is `wkt` when any assignment of that key is `wkt`.
 */
export function collectQueryFields(input: {
  tableIds: readonly string[];
  tableFields: readonly TableField[];
  definitions: readonly FieldDefinition[];
}): ViewQueryField[] {
  const byKey = new Map<string, ViewQueryField>();
  for (const { key, label, field } of collectViewSourceFields(input)) {
    const candidate = {
      key,
      label,
      physicalName: field.physical_name,
      dataType: field.data_type,
    };
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, candidate);
    } else if (isGeometryField(candidate)) {
      byKey.set(key, { ...existing, dataType: candidate.dataType });
    }
  }
  return [...byKey.values()];
}

export function pruneFieldKeys(
  fieldKeys: readonly string[],
  available: readonly ViewQueryField[],
): string[] {
  const allowed = new Set(available.map((field) => field.key));
  return fieldKeys.filter((key) => allowed.has(key));
}

export function nextGeometryKey(
  geometryFieldKey: string,
  fieldKeys: readonly string[],
  fields: readonly ViewQueryField[],
): string {
  if (
    fieldKeys.includes(geometryFieldKey) &&
    isGeometryCandidate(geometryFieldKey, fields)
  ) {
    return geometryFieldKey;
  }
  return "";
}
