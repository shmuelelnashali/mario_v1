/**
 * Which target table a row belongs to, read from the top of its hierarchy:
 * the value of a table's first hierarchy field (A, above B and C) says which
 * table it is.
 */

import "server-only";

import type { FieldLink, TableTree } from "./hierarchy";

/** Fields that sit in a hierarchy of the tree: they have a parent or a child. */
function hierarchyFieldKeys(fields: readonly FieldLink[]): Set<string> {
  const keys = new Set(fields.map((f) => f.fieldKey));
  const inHierarchy = new Set<string>();
  for (const field of fields) {
    if (field.parentFieldKey && keys.has(field.parentFieldKey)) {
      inHierarchy.add(field.fieldKey);
      inHierarchy.add(field.parentFieldKey);
    }
  }
  return inHierarchy;
}

/** The first field of each hierarchy of the tree: no parent, but children. */
function topFieldKeys(fields: readonly FieldLink[]): string[] {
  const keys = new Set(fields.map((f) => f.fieldKey));
  const inHierarchy = hierarchyFieldKeys(fields);
  return fields
    .filter(
      (field) =>
        inHierarchy.has(field.fieldKey) &&
        !(field.parentFieldKey && keys.has(field.parentFieldKey)),
    )
    .map((field) => field.fieldKey);
}

/** The tree lists `code` as a value of its top field `fieldKey`. */
function holdsTopValue(
  tree: TableTree,
  fieldKey: string,
  code: string,
): boolean {
  return tree.edges.some(
    (edge) =>
      edge.fieldKey === fieldKey && edge.code === code && !edge.parentCode,
  );
}

/**
 * The target table the top of the row's hierarchy belongs to. Null when no
 * top field is filled yet, or its value is not one table's alone.
 */
export function targetTableOfTopValue(input: {
  trees: readonly TableTree[];
  values: Record<string, string>;
}): string | null {
  const { trees, values } = input;
  const owners = trees.filter((tree) =>
    topFieldKeys(tree.fields).some((fieldKey) => {
      const code = values[fieldKey] ?? "";
      return code !== "" && holdsTopValue(tree, fieldKey, code);
    }),
  );
  return owners.length === 1 ? (owners[0]?.tableId ?? null) : null;
}

/** Whether the field sits in a hierarchy of any of the trees. */
export function isHierarchyField(
  trees: readonly TableTree[],
  fieldKey: string,
): boolean {
  return trees.some((tree) => hierarchyFieldKeys(tree.fields).has(fieldKey));
}
