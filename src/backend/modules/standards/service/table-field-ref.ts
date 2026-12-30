import "server-only";

import type { DataType } from "../schemas";
import {
  findTableFieldById as findTableFieldRowById,
  listFieldsForCatalog,
  type TableFieldRow,
} from "../repository";

export type TableFieldRef = {
  id: string;
  catalog_id: string;
  catalog_table_id: string;
  data_type: DataType;
  type_params: Record<string, unknown>;
  physical_name: string;
  /** "options": filled from the field's value list (and its hierarchy). */
  fill_mode: TableFieldRow["fill_mode"];
  is_id: boolean;
};

function toTableFieldRef(row: TableFieldRow): TableFieldRef {
  return {
    id: row.id,
    catalog_id: row.catalog_id,
    catalog_table_id: row.catalog_table_id,
    data_type: row.data_type,
    type_params: row.type_params,
    physical_name: row.physical_name,
    fill_mode: row.fill_mode,
    is_id: row.is_id,
  };
}

/** Cross-module field lookup without exposing repository row types. */
export async function findTableFieldById(
  fieldId: string,
): Promise<TableFieldRef | null> {
  const row = await findTableFieldRowById(fieldId);
  return row ? toTableFieldRef(row) : null;
}

/** Every target table's field that writes the given work column. */
export async function listTableFieldsByColumn(
  catalogId: string,
  physicalName: string,
): Promise<TableFieldRef[]> {
  const rows = await listFieldsForCatalog(catalogId);
  return rows
    .filter((row) => row.physical_name === physicalName)
    .map(toTableFieldRef);
}
