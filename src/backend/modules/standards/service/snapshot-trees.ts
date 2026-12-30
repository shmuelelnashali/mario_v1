import "server-only";

import type { HierarchyEdge, TableTree } from "./hierarchy";
import type { StandardSnapshot } from "./snapshot";

export type SnapshotTrees = {
  trees: TableTree[];
  /** table_id → work column of that table's identity field. */
  identityColumnByTable: Map<string, string>;
};

/**
 * Hierarchy trees + identity columns of a snapshot, keyed by **work column**
 * (`physical_name`). The snapshot addresses fields by `field_key`; a field's
 * `physical_name` may differ, and every consumer works on work columns — so the
 * translation lives here, once.
 */
export function snapshotTrees(snapshot: StandardSnapshot): SnapshotTrees {
  const columnOf = new Map(
    snapshot.fields.map((f) => [`${f.table_key}\u0000${f.field_key}`, f]),
  );
  const column = (tableKey: string, fieldKey: string): string =>
    columnOf.get(`${tableKey}\u0000${fieldKey}`)?.physical_name ?? fieldKey;

  const edgesByTableKey = new Map<string, HierarchyEdge[]>();
  for (const node of snapshot.nodes) {
    const list = edgesByTableKey.get(node.table_key) ?? [];
    list.push({
      fieldKey: column(node.table_key, node.field_key),
      code: node.code,
      parentFieldKey: node.parent_field_key
        ? column(node.table_key, node.parent_field_key)
        : "",
      parentCode: node.parent_code ?? "",
      sortOrder: node.sort_order,
    });
    edgesByTableKey.set(node.table_key, list);
  }

  const identityColumnByTable = new Map<string, string>();
  const trees = snapshot.tables.map((table): TableTree => {
    const identityField = snapshot.fields.find(
      (f) => f.table_key === table.table_key && f.is_id,
    );
    if (identityField) {
      identityColumnByTable.set(table.table_id, identityField.physical_name);
    }
    return {
      tableId: table.table_id,
      fields: snapshot.fields
        .filter((f) => f.table_key === table.table_key)
        .map((f) => ({
          fieldKey: f.physical_name,
          parentFieldKey: f.parent_field_key
            ? column(table.table_key, f.parent_field_key)
            : null,
        })),
      edges: edgesByTableKey.get(table.table_key) ?? [],
    };
  });
  return { trees, identityColumnByTable };
}

/**
 * Whether a Dataset can put rows in this table: a table added after the
 * Dataset was created has no identity column in its work table to write.
 * `identityByTable` is `identityColumnByTable`; `fieldKeys` the work columns.
 */
export function canAssignTable(
  identityByTable: ReadonlyMap<string, string>,
  tableId: string,
  fieldKeys: readonly string[],
): boolean {
  const identity = identityByTable.get(tableId);
  return !identity || fieldKeys.includes(identity.toLowerCase());
}
