import "server-only";

import type { ManageDb } from "@/core/db/manage";
import { getManageDb } from "@/core/db/manage";
import type { ManageTx } from "@/core/db/uow";

export type ManageClient = ManageDb | ManageTx;

export type CatalogRow = {
  id: string;
  key: string;
  alias: string;
  display_name: string;
  description: string | null;
  is_active: boolean;
  row_version: number;
  created_at: Date;
  updated_at: Date;
};

export type CatalogTableRow = {
  id: string;
  catalog_id: string;
  key: string;
  alias: string;
  display_name: string;
  description: string | null;
  sde_owner: string;
  sde_password: string;
  is_active: boolean;
  row_version: number;
  created_at: Date;
  updated_at: Date;
};

export type TeamRefRow = {
  id: string;
  name: string;
};

export function db(client?: ManageClient): ManageClient {
  return client ?? getManageDb();
}

export function mapCatalog(row: {
  id: string;
  key: string;
  alias: string;
  displayName: string;
  description: string | null;
  isActive: boolean;
  rowVersion: number;
  createdAt: Date;
  updatedAt: Date;
}): CatalogRow {
  return {
    id: row.id,
    key: row.key,
    alias: row.alias,
    display_name: row.displayName,
    description: row.description,
    is_active: row.isActive,
    row_version: row.rowVersion,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapCatalogTable(row: {
  id: string;
  catalogId: string;
  key: string;
  alias: string;
  displayName: string;
  description: string | null;
  sdeOwner: string;
  sdePassword: string;
  isActive: boolean;
  rowVersion: number;
  createdAt: Date;
  updatedAt: Date;
}): CatalogTableRow {
  return {
    id: row.id,
    catalog_id: row.catalogId,
    key: row.key,
    alias: row.alias,
    display_name: row.displayName,
    description: row.description,
    sde_owner: row.sdeOwner,
    sde_password: row.sdePassword,
    is_active: row.isActive,
    row_version: row.rowVersion,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}
