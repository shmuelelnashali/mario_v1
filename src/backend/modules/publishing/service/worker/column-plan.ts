import "server-only";

import {
  ENTITY_ID_COLUMN,
  type FeatureClassStructure,
  type InsertColumn,
  type TargetColumn,
} from "@/core/oracle";
import type { DataType } from "@/modules/standards/public";

/** A field of the standard, as the publisher needs it. */
export type PublishField = {
  physicalName: string;
  dataType: DataType;
  typeParams: Record<string, unknown>;
  isId: boolean;
};

/** One written column: where its value comes from and where it goes. */
export type PlannedColumn = {
  insert: InsertColumn;
  /** Null: the database fills it in. */
  field: PublishField | null;
  /** Characters the column holds; null when there is no limit. */
  charLength: number | null;
};

export type ColumnPlan = { columns: PlannedColumn[]; problems: string[] };

const DEFAULT_COORDINATE_SYSTEM = 4326;
/** `{8-4-4-4-12}` */
const GUID_LENGTH = 38;

const LONG_TEXT = ["NCLOB", "CLOB"];
const SHORT_TEXT = ["NVARCHAR2", "VARCHAR2"];
const FIXED_TEXT = ["NCHAR", "CHAR"];

function holdsGuid(column: TargetColumn, types: readonly string[]): boolean {
  return (
    types.includes(column.dataType) && (column.charLength ?? 0) >= GUID_LENGTH
  );
}

function holdsInteger(column: TargetColumn): boolean {
  return column.dataType === "NUMBER" && (column.scale ?? 0) === 0;
}

function holdsDouble(column: TargetColumn): boolean {
  if (column.dataType === "NUMBER") return column.scale !== 0;
  return ["FLOAT", "BINARY_DOUBLE"].includes(column.dataType);
}

function canHold(field: PublishField, column: TargetColumn): boolean {
  switch (field.dataType) {
    case "text":
      return [...LONG_TEXT, ...SHORT_TEXT].includes(column.dataType);
    case "guid":
      // A key column is indexed, which a fixed-width type would break.
      return holdsGuid(
        column,
        field.isId ? SHORT_TEXT : [...SHORT_TEXT, ...FIXED_TEXT],
      );
    case "short":
    case "long":
    case "bool":
      return holdsInteger(column);
    case "double":
      return holdsDouble(column);
    case "date":
      return /^TIMESTAMP\(\d\)$/.test(column.dataType);
    case "wkt":
      return false;
  }
}

function insertKind(dataType: DataType): InsertColumn["kind"] {
  switch (dataType) {
    case "short":
    case "long":
    case "double":
    case "bool":
      return "number";
    case "date":
      return "timestamp";
    case "text":
    case "guid":
    case "wkt":
      return "text";
  }
}

function targetColumnName(field: PublishField): string {
  return field.isId ? ENTITY_ID_COLUMN : field.physicalName.toUpperCase();
}

function planFields(
  fields: readonly PublishField[],
  structure: FeatureClassStructure,
): ColumnPlan {
  const byName = new Map(structure.columns.map((c) => [c.name, c]));
  const plan: ColumnPlan = { columns: [], problems: [] };
  const taken = new Set<string>();
  for (const field of fields) {
    if (field.dataType === "wkt") continue;
    const name = targetColumnName(field);
    const column = byName.get(name);
    if (taken.has(name)) {
      plan.problems.push(`two fields map to column ${name}`);
    } else if (!column) {
      plan.problems.push(`column ${name} is missing`);
    } else if (!canHold(field, column)) {
      plan.problems.push(
        `column ${name} is ${column.dataType}, which does not hold ${field.isId ? "the row's id" : field.dataType}`,
      );
    } else {
      plan.columns.push({
        insert: { name, kind: insertKind(field.dataType) },
        field,
        charLength: column.charLength,
      });
    }
    taken.add(name);
  }
  return plan;
}

/**
 * The geodatabase fills these for edits made in ArcGIS, not for SQL. A date
 * the standard also maps keeps its own value where the row has one.
 */
function addTracking(
  columns: PlannedColumn[],
  structure: FeatureClassStructure,
): void {
  const { tracking } = structure;
  if (!tracking) return;
  const now = tracking.isUtc ? "utc_now" : "database_now";
  const wanted = [
    { name: tracking.createdAt, serverValue: now },
    { name: tracking.editedAt, serverValue: now },
    { name: tracking.creator, serverValue: "session_user" },
    { name: tracking.editor, serverValue: "session_user" },
  ] as const;
  for (const { name, serverValue } of wanted) {
    if (!name || !structure.columns.some((c) => c.name === name)) continue;
    const mapped = columns.find((column) => column.insert.name === name);
    if (!mapped) {
      columns.push({
        insert: { name, kind: "server", serverValue },
        field: null,
        charLength: null,
      });
    } else if (mapped.insert.kind === "timestamp") {
      mapped.insert.serverValue = serverValue;
    }
  }
}

function behaviorProblems(structure: FeatureClassStructure): string[] {
  const { behavior } = structure;
  if (!behavior) return ["the geodatabase has no definition of it"];
  // Esri does not support SQL edits on any of these.
  const checks: [boolean, string][] = [
    [structure.isVersioned, "it is versioned"],
    [structure.isArchived, "it has archiving"],
    [behavior.hasDomains, "it has domains"],
    [behavior.hasSubtypes, "it has subtypes"],
    [behavior.hasRelationships, "it is in a relationship class"],
    [behavior.hasAttributeRules, "it has attribute rules"],
  ];
  return checks.filter(([isSet]) => isSet).map(([, problem]) => problem);
}

function shapeProblems(
  geometryField: PublishField | null,
  structure: FeatureClassStructure,
  isEmptyKind: boolean,
): string[] {
  const { shape } = structure;
  if (isEmptyKind) return shape ? ["it has a geometry column"] : [];
  if (!shape) return ["it has no ST_GEOMETRY column"];
  const expected = Number(
    geometryField?.typeParams.srid ?? DEFAULT_COORDINATE_SYSTEM,
  );
  return shape.coordinateSystemId === expected
    ? []
    : [
        `its coordinate system is ${shape.coordinateSystemId ?? "unknown"}, the standard has ${expected}`,
      ];
}

/** Columns that must have a value and get none. */
function unfilledProblems(
  columns: readonly PlannedColumn[],
  structure: FeatureClassStructure,
): string[] {
  const written = new Set(columns.map((column) => column.insert.name));
  if (structure.rowIdColumn) written.add(structure.rowIdColumn);
  if (structure.shape) written.add(structure.shape.column);
  return structure.columns
    .filter((c) => !c.isNullable && !c.hasDefault && !written.has(c.name))
    .map((c) => `column ${c.name} must have a value and no field maps to it`);
}

/** How the standard's fields go into this feature class, or why they cannot. */
export function planColumns(input: {
  fields: readonly PublishField[];
  structure: FeatureClassStructure;
  isEmptyKind: boolean;
}): ColumnPlan {
  const { fields, structure, isEmptyKind } = input;
  const { columns, problems } = planFields(fields, structure);
  addTracking(columns, structure);
  const geometryField = fields.find((f) => f.dataType === "wkt") ?? null;
  return {
    columns,
    problems: [
      ...(structure.rowIdColumn
        ? []
        : ["it is not registered with the geodatabase"]),
      ...behaviorProblems(structure),
      ...shapeProblems(geometryField, structure, isEmptyKind),
      ...(structure.hasUniqueEntityId
        ? []
        : [`${ENTITY_ID_COLUMN} has no unique index of its own`]),
      ...problems,
      ...unfilledProblems(columns, structure),
    ],
  };
}
