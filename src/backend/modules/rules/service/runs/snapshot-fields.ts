import "server-only";

import type { StandardSnapshot } from "@/modules/standards/public";

import type { FieldMeta } from "./context-types";

export function snapshotFields(snapshot: StandardSnapshot): FieldMeta[] {
  const tableIdByKey = new Map(
    snapshot.tables.map((t) => [t.table_key, t.table_id]),
  );
  return snapshot.fields.map((f) => ({
    field_key: f.field_key,
    physical_name: f.physical_name,
    data_type: f.data_type,
    type_params: f.type_params,
    is_id: f.is_id,
    catalog_table_id: tableIdByKey.get(f.table_key) ?? "",
    parent_field_key: f.parent_field_key,
  }));
}
