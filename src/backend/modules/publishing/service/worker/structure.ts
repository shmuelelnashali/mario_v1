import "server-only";

import type { FeatureClassStructure, TargetColumn } from "@/core/oracle";

/** A structure as named facts: what is stored, compared and shown. */
export type StructureFacts = Record<string, string>;

function columnFact(column: TargetColumn): string {
  return [
    column.dataType,
    column.charLength === null ? "" : `(${column.charLength})`,
    column.scale === null ? "" : ` scale ${column.scale}`,
    column.isNullable ? "" : " not null",
    column.hasDefault ? " default" : "",
  ].join("");
}

function shapeFact(shape: FeatureClassStructure["shape"]): string {
  if (!shape) return "none";
  const system = shape.coordinateSystemId ?? "unknown";
  return `${shape.column} srid ${shape.srid} cs ${system}`;
}

function trackingFact(tracking: FeatureClassStructure["tracking"]): string {
  if (!tracking) return "off";
  const { isUtc, createdAt, creator, editedAt, editor } = tracking;
  const columns = [createdAt, creator, editedAt, editor];
  return [
    isUtc ? "UTC" : "database time",
    ...columns.map((name) => name ?? "-"),
  ].join(" ");
}

export function structureFacts(
  structure: FeatureClassStructure,
): StructureFacts {
  return {
    "row id": structure.rowIdColumn ?? "none",
    shape: shapeFact(structure.shape),
    "editor tracking": trackingFact(structure.tracking),
    ...Object.fromEntries(
      structure.columns.map((c) => [`column ${c.name}`, columnFact(c)]),
    ),
  };
}

/** What differs from the accepted structure, one line each. */
export function structureChanges(
  accepted: Readonly<Record<string, unknown>>,
  current: StructureFacts,
): string[] {
  const names = [
    ...new Set([...Object.keys(accepted), ...Object.keys(current)]),
  ];
  return names
    .sort((a, b) => a.localeCompare(b, "en"))
    .flatMap((name) => {
      const before = accepted[name];
      const now = current[name];
      if (before === now) return [];
      if (now === undefined) return [`${name} was removed`];
      if (before === undefined) return [`${name} was added (${now})`];
      return [
        `${name}: was ${JSON.stringify(before)}, now ${JSON.stringify(now)}`,
      ];
    });
}
