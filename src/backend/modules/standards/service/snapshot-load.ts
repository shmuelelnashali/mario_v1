import "server-only";

import { listActiveTables } from "@/modules/catalog/public";

import * as repository from "../repository";
import {
  buildSnapshot,
  type SnapshotBuildInput,
  type StandardSnapshot,
} from "./snapshot";
import { loadSnapshotRules } from "./snapshot-load-extras";

async function loadSnapshotBuildInput(
  catalogId: string,
): Promise<SnapshotBuildInput> {
  const tables = await listActiveTables(catalogId);
  const fields = await repository.listFieldsForCatalog(catalogId);
  const fieldIds = fields.map((f) => f.id);
  const values = await repository.listValuesForFields(fieldIds);
  const nodes = await repository.listNodesForFields(fieldIds);

  const fieldKeyById = new Map<string, string>();
  for (const field of fields) {
    const def = await repository.findFieldDefinitionById(
      field.field_definition_id,
    );
    fieldKeyById.set(field.id, def?.key ?? field.physical_name);
  }

  const ruleSections = await loadSnapshotRules(catalogId);

  return {
    catalogId,
    tables: tables.map((t) => ({
      id: t.id,
      key: t.key,
      display_name: t.display_name,
    })),
    fields: fields.map((f) => ({
      id: f.id,
      catalog_table_id: f.catalog_table_id,
      field_key: fieldKeyById.get(f.id) ?? f.physical_name,
      data_type: f.data_type,
      type_params: f.type_params,
      physical_name: f.physical_name,
      fill_mode: f.fill_mode,
      is_id: f.is_id,
      sort_order: f.sort_order,
      parent_field_id: f.parent_field_id,
      depth: f.depth,
    })),
    values: values.map((v) => ({
      id: v.id,
      table_field_id: v.table_field_id,
      code: v.code,
      label_he: v.label_he,
      status: v.status,
    })),
    nodes: nodes.map((n) => ({
      id: n.id,
      table_field_id: n.table_field_id,
      value_id: n.value_id,
      parent_field_id: n.parent_field_id,
      parent_node_id: n.parent_node_id,
      sort_order: n.sort_order,
    })),
    ...ruleSections,
  };
}

/** Live snapshot of a catalog's current standard (no stored copy). */
export async function loadStandardSnapshot(
  catalogId: string,
): Promise<StandardSnapshot> {
  return buildSnapshot(await loadSnapshotBuildInput(catalogId));
}
