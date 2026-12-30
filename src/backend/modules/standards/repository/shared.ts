import "server-only";

import type { ManageDb } from "@/core/db/manage";
import { getManageDb } from "@/core/db/manage";
import type { ManageTx } from "@/core/db/uow";

import type { FieldDefinitionStatus } from "../schemas";
import type { DataType } from "../schemas";

export type ManageClient = ManageDb | ManageTx;

export type FillMode = "manual" | "options" | "raw_column";
export type ValueStatus = "active" | "retired";

export type FieldDefinitionRow = {
  id: string;
  key: string;
  label_he: string;
  description: string | null;
  notes: string | null;
  status: FieldDefinitionStatus;
  rejection_reason: string | null;
  proposed_by: string;
  proposed_for_catalog_id: string | null;
  decided_by: string | null;
  decided_at: Date | null;
  is_system: boolean;
  row_version: number;
  created_at: Date;
  updated_at: Date;
};

export type TableFieldRow = {
  id: string;
  catalog_id: string;
  catalog_table_id: string;
  field_definition_id: string;
  data_type: DataType;
  type_params: Record<string, unknown>;
  physical_name: string;
  fill_mode: FillMode;
  is_id: boolean;
  sort_order: number;
  parent_field_id: string | null;
  depth: number;
  parent_depth: number;
  row_version: number;
  created_at: Date;
  updated_at: Date;
};

export type TableFieldValueRow = {
  id: string;
  table_field_id: string;
  code: string;
  label_he: string;
  status: ValueStatus;
  row_version: number;
  created_at: Date;
  updated_at: Date;
};

export type TableFieldNodeRow = {
  id: string;
  table_field_id: string;
  value_id: string;
  parent_field_id: string | null;
  parent_node_id: string | null;
  sort_order: number;
  row_version: number;
  created_at: Date;
  updated_at: Date;
};

export function db(client?: ManageClient): ManageClient {
  return client ?? getManageDb();
}

export function mapFieldDefinition(row: {
  id: string;
  key: string;
  labelHe: string;
  description: string | null;
  notes: string | null;
  status: string;
  rejectionReason: string | null;
  proposedBy: string;
  proposedForCatalogId: string | null;
  decidedBy: string | null;
  decidedAt: Date | null;
  isSystem: boolean;
  rowVersion: number;
  createdAt: Date;
  updatedAt: Date;
}): FieldDefinitionRow {
  return {
    id: row.id,
    key: row.key,
    label_he: row.labelHe,
    description: row.description,
    notes: row.notes,
    status: row.status as FieldDefinitionStatus,
    rejection_reason: row.rejectionReason,
    proposed_by: row.proposedBy,
    proposed_for_catalog_id: row.proposedForCatalogId,
    decided_by: row.decidedBy,
    decided_at: row.decidedAt,
    is_system: row.isSystem,
    row_version: row.rowVersion,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapTableField(row: {
  id: string;
  catalogId: string;
  catalogTableId: string;
  fieldDefinitionId: string;
  dataType: string;
  typeParams: unknown;
  physicalName: string;
  fillMode: string;
  isId: boolean;
  sortOrder: number;
  parentFieldId: string | null;
  depth: number;
  parentDepth: number;
  rowVersion: number;
  createdAt: Date;
  updatedAt: Date;
}): TableFieldRow {
  return {
    id: row.id,
    catalog_id: row.catalogId,
    catalog_table_id: row.catalogTableId,
    field_definition_id: row.fieldDefinitionId,
    data_type: row.dataType as DataType,
    type_params: (row.typeParams ?? {}) as Record<string, unknown>,
    physical_name: row.physicalName,
    fill_mode: row.fillMode as FillMode,
    is_id: row.isId,
    sort_order: row.sortOrder,
    parent_field_id: row.parentFieldId,
    depth: row.depth,
    parent_depth: row.parentDepth,
    row_version: row.rowVersion,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapTableFieldValue(row: {
  id: string;
  tableFieldId: string;
  code: string;
  labelHe: string;
  status: string;
  rowVersion: number;
  createdAt: Date;
  updatedAt: Date;
}): TableFieldValueRow {
  return {
    id: row.id,
    table_field_id: row.tableFieldId,
    code: row.code,
    label_he: row.labelHe,
    status: row.status as ValueStatus,
    row_version: row.rowVersion,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapTableFieldNode(row: {
  id: string;
  tableFieldId: string;
  valueId: string;
  parentFieldId: string | null;
  parentNodeId: string | null;
  sortOrder: number;
  rowVersion: number;
  createdAt: Date;
  updatedAt: Date;
}): TableFieldNodeRow {
  return {
    id: row.id,
    table_field_id: row.tableFieldId,
    value_id: row.valueId,
    parent_field_id: row.parentFieldId,
    parent_node_id: row.parentNodeId,
    sort_order: row.sortOrder,
    row_version: row.rowVersion,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}
