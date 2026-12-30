import "server-only";

import type { InsertRow } from "@/core/oracle";
import type { PublishRow } from "@/core/physical";
import { convertValue, isValidValueForType } from "@/modules/standards/public";

import type { PlannedColumn, PublishField } from "./column-plan";
import { kindOfGeometry, type FeatureClassKind } from "./feature-class-name";

type Converted =
  | { isOk: true; value: string | number | null }
  | { isOk: false; reason: string };

const ISO_DATE =
  /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?\s?(Z|[+-]\d{2}:?\d{2})?)?$/i;

/** ISO text of an instant, or null when there is none such. */
function isoOf(text: string): string | null {
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** The date and time as written, and the offset they were written in. */
function parseIsoDate(raw: string): { local: string; offset: string } | null {
  const match = ISO_DATE.exec(raw.trim());
  if (!match) return null;
  const [, day, minutes = "00:00", seconds = "00", fraction = ""] = match;
  const millis = fraction.padEnd(3, "0").slice(0, 3);
  return {
    local: `${String(day)}T${minutes}:${seconds}.${millis}`,
    offset: (match[5] ?? "Z")
      .toUpperCase()
      .replace(/^([+-]\d{2})(\d{2})$/, "$1:$2"),
  };
}

/**
 * `YYYY-MM-DD HH:MM:SS.mmm` in UTC. A time without an offset is taken as UTC.
 * Null for anything but an ISO date: guessing day and month order is worse.
 */
export function toUtcTimestamp(raw: string): string | null {
  const parsed = parseIsoDate(raw);
  if (!parsed) return null;
  const { local, offset } = parsed;
  // A day the month does not have rolls over instead of failing.
  if (isoOf(`${local}Z`) !== `${local}Z`) return null;
  return isoOf(`${local}${offset}`)?.replace("T", " ").replace("Z", "") ?? null;
}

function convertText(raw: string, charLength: number | null): Converted {
  if (charLength !== null && raw.length > charLength) {
    return {
      isOk: false,
      reason: `is ${raw.length} characters long, the column holds ${charLength}`,
    };
  }
  return { isOk: true, value: raw };
}

function convertDate(raw: string): Converted {
  const value = toUtcTimestamp(raw);
  return value
    ? { isOk: true, value }
    : {
        isOk: false,
        reason: "is not a date as YYYY-MM-DD, with or without a time",
      };
}

function convertBool(raw: string): Converted {
  const result = convertValue({ value: raw, from: "text", to: "bool" });
  return result.ok
    ? { isOk: true, value: result.value === "true" ? 1 : 0 }
    : { isOk: false, reason: "is not a valid bool" };
}

function convertValid(
  field: PublishField,
  raw: string,
  charLength: number | null,
): Converted {
  switch (field.dataType) {
    case "short":
    case "long":
    case "double":
      return { isOk: true, value: Number(raw) };
    case "bool":
      return convertBool(raw);
    case "date":
      return convertDate(raw);
    case "guid":
      return { isOk: true, value: `{${raw.trim().toUpperCase()}}` };
    case "text":
    case "wkt":
      return convertText(raw, charLength);
  }
}

function convertField(
  field: PublishField,
  raw: string,
  charLength: number | null,
): Converted {
  if (raw.trim() === "") {
    return field.isId
      ? { isOk: false, reason: "is empty" }
      : { isOk: true, value: null };
  }
  return isValidValueForType(raw, field.dataType, field.typeParams)
    ? convertValid(field, raw, charLength)
    : { isOk: false, reason: `is not a valid ${field.dataType}` };
}

/** The feature class kind of a row, or why its geometry cannot be written. */
export function kindOfRow(
  row: Pick<PublishRow, "geometry">,
): { kind: FeatureClassKind } | { reason: string } {
  const { geometry } = row;
  if (!geometry) return { kind: "EMPTY" };
  if (geometry.type === null) return { reason: "The geometry cannot be read" };
  if (geometry.is_empty) return { reason: "The geometry has no points" };
  if (geometry.dimensions > 2) {
    return {
      reason: "The geometry has Z or M values, only X and Y are written",
    };
  }
  const kind = kindOfGeometry(geometry.type);
  return kind
    ? { kind }
    : { reason: `No feature class takes a ${geometry.type}` };
}

/** The row's values in the order of the columns, or every value that is wrong. */
export function toInsertRow(
  row: PublishRow,
  columns: readonly PlannedColumn[],
): { insert: InsertRow } | { reason: string } {
  const values: InsertRow["values"] = [];
  const problems: string[] = [];
  for (const { field, charLength } of columns) {
    if (!field) {
      values.push(null);
      continue;
    }
    const raw = row.fields[field.physicalName] ?? "";
    const converted = convertField(field, raw, charLength);
    if (converted.isOk) values.push(converted.value);
    else problems.push(`${field.physicalName} ${converted.reason}`);
  }
  return problems.length > 0
    ? { reason: problems.join("; ") }
    : { insert: { values, wkb: row.geometry?.wkb ?? null } };
}
