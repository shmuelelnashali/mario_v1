import "server-only";

import {
  optionsFor,
  parentsOfValue,
  type FieldLink,
  type HierarchyEdge,
  type TableTree,
} from "./hierarchy";

function parentOf(fields: readonly FieldLink[], fieldKey: string): string {
  const parent = fields.find((f) => f.fieldKey === fieldKey)?.parentFieldKey;
  if (!parent) return "";
  return fields.some((f) => f.fieldKey === parent) ? parent : "";
}

function childrenOf(fields: readonly FieldLink[], fieldKey: string): string[] {
  return fields
    .filter((f) => parentOf(fields, f.fieldKey) === fieldKey)
    .map((f) => f.fieldKey);
}

function edgesFor(
  edges: readonly HierarchyEdge[],
  fieldKey: string,
): HierarchyEdge[] {
  return edges
    .filter((e) => e.fieldKey === fieldKey)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function hasHierarchyEdges(
  edges: readonly HierarchyEdge[],
  fieldKey: string,
): boolean {
  return edges.some((e) => e.fieldKey === fieldKey);
}

function isAssignedPathValueValid(input: {
  fields: readonly FieldLink[];
  edges: readonly HierarchyEdge[];
  fieldKey: string;
  code: string;
  values: Record<string, string>;
}): boolean {
  const { fields, edges, fieldKey, code, values } = input;
  if (!hasHierarchyEdges(edges, fieldKey)) return true;
  const parentKey = parentOf(fields, fieldKey);
  if (!parentKey) {
    if (optionsFor(edges, fieldKey, "").includes(code)) return true;
    return edgesFor(edges, fieldKey).some(
      (e) => e.code === code && !e.parentCode,
    );
  }
  const parentCode = values[parentKey] ?? "";
  if (!parentCode) {
    return edgesFor(edges, fieldKey).some(
      (e) => e.code === code && !e.parentCode,
    );
  }
  return parentsOfValue(edges, fieldKey, code).includes(parentCode);
}

function clearDescendantValues(input: {
  fields: readonly FieldLink[];
  fieldKey: string;
  values: Record<string, string>;
}): void {
  for (const child of childrenOf(input.fields, input.fieldKey)) {
    input.values[child] = "";
    clearDescendantValues({
      fields: input.fields,
      fieldKey: child,
      values: input.values,
    });
  }
}

function hierarchyFieldOrder(fields: readonly FieldLink[]): string[] {
  const order: string[] = [];
  const walk = (fieldKey: string): void => {
    order.push(fieldKey);
    for (const child of childrenOf(fields, fieldKey)) walk(child);
  };
  for (const field of fields) {
    if (!parentOf(fields, field.fieldKey)) walk(field.fieldKey);
  }
  return order;
}

/** Top-down hierarchy path check for target assignment (L10). */
export function sanitizeAssignedPath(input: {
  tree: TableTree;
  values: Record<string, string>;
}): { values: Record<string, string>; warnedFields: string[] } {
  const values = { ...input.values };
  const warnedFields: string[] = [];
  for (const fieldKey of hierarchyFieldOrder(input.tree.fields)) {
    const code = values[fieldKey] ?? "";
    if (!code) continue;
    const isValid = isAssignedPathValueValid({
      fields: input.tree.fields,
      edges: input.tree.edges,
      fieldKey,
      code,
      values,
    });
    if (isValid) continue;
    values[fieldKey] = "";
    warnedFields.push(fieldKey);
    clearDescendantValues({
      fields: input.tree.fields,
      fieldKey,
      values,
    });
  }
  return { values, warnedFields };
}
