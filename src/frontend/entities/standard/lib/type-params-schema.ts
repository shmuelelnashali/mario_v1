/** The slice of JSON Schema the server emits for `type_params` (see `GET /api/field-types`). */
export type TypeParamProperty = {
  type?: "integer" | "number" | "string" | "boolean" | "object";
  enum?: string[];
  default?: unknown;
  minimum?: number;
  exclusiveMinimum?: number;
};

export type TypeParamsSchema = {
  properties: Record<string, TypeParamProperty>;
};

export const TARGET_STORAGE_KEY = "target_storage";

/** Narrow an untyped catalog entry to the shape the form understands. */
export function toTypeParamsSchema(
  raw: Record<string, unknown> | undefined,
): TypeParamsSchema {
  const properties = raw?.properties;
  return {
    properties:
      typeof properties === "object" && properties !== null
        ? (properties as Record<string, TypeParamProperty>)
        : {},
  };
}

/** Smallest value an integer input should accept, from the schema bounds. */
export function minimumFor(property: TypeParamProperty): number | undefined {
  if (property.minimum !== undefined) {
    return property.minimum;
  }
  if (property.exclusiveMinimum !== undefined) {
    return property.type === "integer"
      ? property.exclusiveMinimum + 1
      : property.exclusiveMinimum;
  }
  return undefined;
}

/** Compact one-line summary: `text (50)`, `double (10,2)`, `wkt · line · 2039`. */
export function summarizeTypeParams(
  dataType: string,
  params: Record<string, unknown>,
): string {
  const parts = Object.entries(params)
    .filter(([key, value]) => key !== TARGET_STORAGE_KEY && value !== undefined)
    .map(([, value]) => String(value));
  if (parts.length === 0) {
    return dataType;
  }
  return dataType === "wkt"
    ? [dataType, ...parts].join(" · ")
    : `${dataType} (${parts.join(",")})`;
}
