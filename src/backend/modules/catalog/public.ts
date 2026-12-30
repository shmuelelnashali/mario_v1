import "server-only";

import { cache } from "react";

import {
  assertCanViewCatalog,
  getAuthzSnapshot,
} from "@/modules/identity/public";

import {
  countDatasetsForCatalog,
  findCatalogById,
  findTable,
  listActiveTablesForCatalog,
  listCatalogs,
  listCatalogsByIds,
  listTablesForCatalog,
} from "./repository";
import type { CatalogDto, CatalogTableDto } from "./schemas";
import {
  toCatalogDto,
  toCatalogDtoList,
  toCatalogTableDto,
} from "./service/shared";

export type { ConditionsV1, CatalogDto, CatalogTableDto } from "./schemas";
export { comparableOf, type Comparable } from "./schemas";
export {
  assertConditionValues,
  compileConditionsToSql,
  evaluateConditions,
  parseConditionsV1,
  type CompiledConditions,
  type ConditionRow,
} from "./service/conditions";

/** Other modules / RSC: load a catalog row by id (null if missing). */
export async function getCatalogById(catalogId: string) {
  return findCatalogById(catalogId);
}

/** Other modules: active target tables for a catalog. */
export async function listActiveTables(catalogId: string) {
  return listActiveTablesForCatalog(catalogId);
}

/** Other modules: number of datasets of a catalog. */
export async function countCatalogDatasets(catalogId: string) {
  return countDatasetsForCatalog(catalogId);
}

/** Other modules: every target table of a catalog, including archived ones. */
export async function listAllTables(catalogId: string) {
  return listTablesForCatalog({ catalogId, includeArchived: true });
}

/** Other modules: one table in a catalog (null if missing). */
export async function getCatalogTable(catalogId: string, tableId: string) {
  return findTable({ catalogId, tableId });
}

/** RSC: catalogs the current user can see (API `CatalogDto` shape). */
export const listCatalogsForPage = cache(
  async (input?: { includeArchived?: boolean }): Promise<CatalogDto[]> => {
    const snap = await getAuthzSnapshot();
    const canIncludeArchived = Boolean(input?.includeArchived);
    const rows = snap.user.isSuperAdmin
      ? await listCatalogs({ includeArchived: canIncludeArchived })
      : await listCatalogsByIds({
          ids: [...snap.catalogIds],
          includeArchived: canIncludeArchived,
        });
    return toCatalogDtoList(rows);
  },
);

/** RSC: one catalog DTO if the caller may view it (including archived). */
export const getCatalogForPage = cache(
  async (catalogId: string): Promise<CatalogDto | null> => {
    const snap = await getAuthzSnapshot();
    assertCanViewCatalog(snap, catalogId);
    const row = await findCatalogById(catalogId);
    if (!row) {
      return null;
    }
    return toCatalogDto(row);
  },
);

/** RSC: tables for a catalog the caller may view. */
export const listCatalogTablesForPage = cache(
  async (
    catalogId: string,
    input?: { includeArchived?: boolean },
  ): Promise<CatalogTableDto[] | null> => {
    const snap = await getAuthzSnapshot();
    assertCanViewCatalog(snap, catalogId);
    const catalog = await findCatalogById(catalogId);
    if (!catalog) {
      return null;
    }
    const rows = await listTablesForCatalog({
      catalogId,
      includeArchived: Boolean(input?.includeArchived),
    });
    return rows.map(toCatalogTableDto);
  },
);
