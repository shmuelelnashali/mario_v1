import "server-only";

import {
  snapshotTrees,
  type DataType,
  type StandardSnapshot,
  type TableTree,
} from "@/modules/standards/public";

export type FieldTypeMeta = {
  tableId: string;
  fieldKey: string;
  dataType: DataType;
  typeParams: Record<string, unknown>;
  isId: boolean;
};
function asDataType(raw: string | undefined): DataType {
  const known = new Set([
    "text",
    "short",
    "long",
    "double",
    "bool",
    "date",
    "guid",
    "wkt",
  ]);
  if (raw && known.has(raw)) return raw as DataType;
  return "text";
}

export function loadTrees(snapshot: StandardSnapshot): {
  trees: TableTree[];
  identityByTable: Map<string, string>;
  fieldMetas: FieldTypeMeta[];
} {
  const { trees, identityColumnByTable } = snapshotTrees(snapshot);
  const tableIdByKey = new Map(
    snapshot.tables.map((t) => [t.table_key, t.table_id]),
  );
  const fieldMetas: FieldTypeMeta[] = snapshot.fields.flatMap((field) => {
    const tableId = tableIdByKey.get(field.table_key);
    if (!tableId) return [];
    return [
      {
        tableId,
        fieldKey: field.physical_name,
        dataType: asDataType(field.data_type),
        typeParams: field.type_params,
        isId: field.is_id,
      },
    ];
  });
  return { trees, identityByTable: identityColumnByTable, fieldMetas };
}
