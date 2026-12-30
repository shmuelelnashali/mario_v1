/**
 * Pure type conversion matrix for field codes. No DB / server-only.
 */

import "server-only";

import { asText } from "@/core/text";

import {
  buildTypeParamsJsonSchemas,
  dataTypeSchema,
  parseTypeParams,
  type CastKind,
  type DataType,
  type FieldTypesOptions,
  type TypeParams,
} from "../schemas";

export type ConvertOk = { ok: true; value: string };
export type ConvertFail = { ok: false; reason: string };
export type ConvertResult = ConvertOk | ConvertFail;

const NUMERIC: ReadonlySet<DataType> = new Set(["short", "long", "double"]);

const NUMERIC_RANK: Record<"short" | "long" | "double", number> = {
  short: 1,
  long: 2,
  double: 3,
};

const GUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const WKT_PREFIX: Record<string, string[]> = {
  point: ["POINT"],
  line: ["LINESTRING"],
  polygon: ["POLYGON"],
  multipoint: ["MULTIPOINT"],
  multiline: ["MULTILINESTRING"],
  multipolygon: ["MULTIPOLYGON"],
  any: [
    "POINT",
    "LINESTRING",
    "POLYGON",
    "MULTIPOINT",
    "MULTILINESTRING",
    "MULTIPOLYGON",
  ],
};

export function castKind(from: DataType, to: DataType): CastKind {
  if (from === to) {
    if (from === "text") return "always";
    if (NUMERIC.has(from)) return "always";
    if (from === "wkt") return "always";
    return "always";
  }
  if (to === "text") return "always";
  if (from === "text") return "by_value";
  if (NUMERIC.has(from) && NUMERIC.has(to)) {
    const fromRank = NUMERIC_RANK[from as "short" | "long" | "double"];
    const toRank = NUMERIC_RANK[to as "short" | "long" | "double"];
    return fromRank <= toRank ? "always" : "by_value";
  }
  return "never";
}

function parseBool(raw: string): boolean | null {
  const v = raw.trim().toLowerCase();
  if (["true", "1", "yes", "y"].includes(v)) return true;
  if (["false", "0", "no", "n"].includes(v)) return false;
  return null;
}

function isValidDate(raw: string, withTime: boolean): boolean {
  const trimmed = raw.trim();
  if (withTime) {
    const ms = Date.parse(trimmed);
    return !Number.isNaN(ms);
  }
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(trimmed) && !Number.isNaN(Date.parse(trimmed))
  );
}

function isValidWkt(raw: string, geometryType: string): boolean {
  const trimmed = raw.trim();
  const prefixes = WKT_PREFIX[geometryType] ?? WKT_PREFIX.any ?? [];
  return prefixes.some(
    (p) =>
      trimmed.toUpperCase().startsWith(`${p} `) ||
      trimmed.toUpperCase().startsWith(`${p}(`),
  );
}

function inIntegerRange(n: number, dataType: "short" | "long"): boolean {
  if (dataType === "short") return n >= -32768 && n <= 32767;
  return n >= -2147483648 && n <= 2147483647;
}

function withinBounds(n: number, params: TypeParams): boolean {
  const p = params as { min?: number; max?: number };
  if (p.min !== undefined && n < p.min) return false;
  if (p.max !== undefined && n > p.max) return false;
  return true;
}

function fitsInteger(
  n: number,
  dataType: "short" | "long",
  params: TypeParams,
): boolean {
  if (!Number.isInteger(n)) return false;
  if (!inIntegerRange(n, dataType)) return false;
  return withinBounds(n, params);
}

function fitsDouble(n: number, params: TypeParams): boolean {
  if (!Number.isFinite(n)) return false;
  const p = params as { scale?: number };
  if (p.scale !== undefined) {
    const factor = 10 ** p.scale;
    if (Math.round(n * factor) / factor !== n) return false;
  }
  return true;
}

function isValidText(raw: string, params: TypeParams): boolean {
  const max = (params as { max_length?: number }).max_length;
  return max === undefined || raw.length <= max;
}

function isValidNumericInteger(
  raw: string,
  dataType: "short" | "long",
  params: TypeParams,
): boolean {
  if (!/^-?\d+$/.test(raw.trim())) return false;
  return fitsInteger(Number(raw), dataType, params);
}

function boolConvertResult(raw: string): ConvertResult {
  if (parseBool(raw) === null) {
    return { ok: false, reason: "Invalid bool" };
  }
  const isTrue = parseBool(raw) === true;
  return { ok: true, value: isTrue ? "true" : "false" };
}

function validateNonEmptyForType(
  raw: string,
  dataType: DataType,
  params: TypeParams,
): boolean {
  switch (dataType) {
    case "text":
      return isValidText(raw, params);
    case "short":
    case "long":
      return isValidNumericInteger(raw, dataType, params);
    case "double":
      return fitsDouble(Number(raw), params);
    case "date": {
      const isWithTime = Boolean((params as { with_time?: boolean }).with_time);
      return isValidDate(raw, isWithTime);
    }
    case "guid":
      return GUID_RE.test(raw.trim());
    case "bool":
      return parseBool(raw) !== null;
    case "wkt": {
      const geometryType =
        (params as { geometry_type?: string }).geometry_type ?? "any";
      return isValidWkt(raw, geometryType);
    }
    default:
      return false;
  }
}

/** Validate that a stored code/value is legal for the field type. */
export function isValidValueForType(
  value: unknown,
  dataType: DataType,
  typeParams: unknown = {},
): boolean {
  const params = parseTypeParams(dataType, typeParams);
  const raw = asText(value);
  if (raw === "") return true;
  return validateNonEmptyForType(raw, dataType, params);
}

function convertSameType(
  raw: string,
  to: DataType,
  params: TypeParams,
): ConvertResult {
  if (!isValidValueForType(raw, to, params)) {
    return { ok: false, reason: `Value invalid for ${to}` };
  }
  if (to === "bool") return boolConvertResult(raw);
  return { ok: true, value: raw };
}

function convertToText(raw: string, params: TypeParams): ConvertResult {
  const max = (params as { max_length?: number }).max_length;
  if (max !== undefined && raw.length > max) {
    return { ok: false, reason: "Exceeds max_length" };
  }
  return { ok: true, value: raw };
}

function convertFromTextOrNumeric(input: {
  raw: string;
  from: DataType;
  to: DataType;
  params: TypeParams;
}): ConvertResult | null {
  const { raw, from, to, params } = input;
  if (from !== "text" && !(NUMERIC.has(from) && NUMERIC.has(to))) {
    return null;
  }
  if (!isValidValueForType(raw, to, params)) {
    return { ok: false, reason: `Value invalid for ${to}` };
  }
  if (to === "bool") return boolConvertResult(raw);
  return { ok: true, value: raw.trim() };
}

export function convertValue(input: {
  value: unknown;
  from: DataType;
  to: DataType;
  toParams?: unknown;
}): ConvertResult {
  const { value, from, to, toParams = {} } = input;
  const kind = castKind(from, to);
  if (kind === "never") {
    return { ok: false, reason: `Cannot convert ${from} to ${to}` };
  }
  const raw = asText(value);
  if (raw === "") return { ok: true, value: "" };

  const params = parseTypeParams(to, toParams);

  if (from === to) {
    return convertSameType(raw, to, params);
  }

  if (to === "text") {
    return convertToText(raw, params);
  }

  const narrowed = convertFromTextOrNumeric({ raw, from, to, params });
  if (narrowed) return narrowed;

  return { ok: false, reason: `Cannot convert ${from} to ${to}` };
}

export function buildFieldTypesOptions(): FieldTypesOptions {
  const dataTypes = dataTypeSchema.options;
  const typeParams: Record<string, string[]> = {
    text: ["max_length?", "target_storage?"],
    short: ["min?", "max?", "target_storage?"],
    long: ["min?", "max?", "target_storage?"],
    double: ["precision?", "scale?", "target_storage?"],
    date: ["with_time", "target_storage?"],
    guid: ["target_storage?"],
    bool: ["target_storage?"],
    wkt: ["geometry_type", "srid?", "target_storage?"],
  };
  const castMatrix = {} as FieldTypesOptions["cast_matrix"];
  for (const from of dataTypes) {
    castMatrix[from] = {} as Record<DataType, CastKind>;
    for (const to of dataTypes) {
      castMatrix[from][to] = castKind(from, to);
    }
  }
  return {
    data_types: [...dataTypes],
    type_params: typeParams,
    type_params_schema: buildTypeParamsJsonSchemas(),
    cast_matrix: castMatrix,
  };
}
