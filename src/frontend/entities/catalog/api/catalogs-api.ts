import { configureApiClient } from "@/shared/api/client";
import {
  catalogsArchive,
  catalogsCreate,
  catalogsGet,
  catalogsList,
  catalogsPatch,
  catalogTablesArchive,
  catalogTablesCreate,
  catalogTablesList,
  catalogTablesPatch,
  type CreateCatalogBody,
  type CreateCatalogTableBody,
  type Catalog,
  type CatalogListResponse,
  type CatalogTable,
  type CatalogTableListResponse,
  type PatchCatalogBody,
  type PatchCatalogTableBody,
} from "@/shared/api/generated";
import {
  zCatalog,
  zCatalogListResponse,
  zCatalogTable,
  zCatalogTableListResponse,
} from "@/shared/api/generated/zod.gen";

import { toCatalogsApiErrorFromResult } from "./catalogs-api-error";

export type { Catalog, CatalogTable };
export type CatalogList = CatalogListResponse;
export type CatalogTableList = CatalogTableListResponse;

type SdkResult<T> = {
  data?: T;
  error?: unknown;
  response: Response;
};

function unwrap<T>(result: SdkResult<T>, parse: (data: unknown) => T): T {
  if (result.error || result.data === undefined) {
    throw toCatalogsApiErrorFromResult({
      error: result.error,
      response: result.response,
    });
  }
  return parse(result.data);
}

function ifMatchHeaders(rowVersion: number): { "If-Match": string } {
  return { "If-Match": String(rowVersion) };
}

export async function fetchCatalogs(input?: {
  includeArchived?: boolean;
}): Promise<CatalogList> {
  configureApiClient();
  const result = await catalogsList({
    query: input?.includeArchived
      ? { include_archived: "true" as const }
      : undefined,
  });
  return unwrap(result, (data) => zCatalogListResponse.parse(data));
}

export async function fetchCatalog(catalogId: string): Promise<Catalog> {
  configureApiClient();
  const result = await catalogsGet({ path: { catalogId } });
  return unwrap(result, (data) => zCatalog.parse(data));
}

export async function createCatalog(body: CreateCatalogBody): Promise<Catalog> {
  configureApiClient();
  const result = await catalogsCreate({ body });
  return unwrap(result, (data) => zCatalog.parse(data));
}

export async function updateCatalog(input: {
  catalogId: string;
  body: PatchCatalogBody;
  rowVersion: number;
}): Promise<Catalog> {
  configureApiClient();
  const result = await catalogsPatch({
    path: { catalogId: input.catalogId },
    body: input.body,
    headers: ifMatchHeaders(input.rowVersion),
  });
  return unwrap(result, (data) => zCatalog.parse(data));
}

export async function archiveCatalog(input: {
  catalogId: string;
  rowVersion?: number;
}): Promise<void> {
  configureApiClient();
  const result = await catalogsArchive({
    path: { catalogId: input.catalogId },
    ...(input.rowVersion !== undefined
      ? { headers: ifMatchHeaders(input.rowVersion) }
      : {}),
  });
  if (result.error) {
    throw toCatalogsApiErrorFromResult(result);
  }
}

export async function fetchCatalogTables(
  catalogId: string,
  input?: { includeArchived?: boolean },
): Promise<CatalogTableList> {
  configureApiClient();
  const result = await catalogTablesList({
    path: { catalogId },
    query: input?.includeArchived
      ? { include_archived: "true" as const }
      : undefined,
  });
  return unwrap(result, (data) => zCatalogTableListResponse.parse(data));
}

export async function createCatalogTable(
  catalogId: string,
  body: CreateCatalogTableBody,
  confirmStructureChange?: boolean,
): Promise<CatalogTable> {
  configureApiClient();
  const result = await catalogTablesCreate({
    path: { catalogId },
    query: confirmStructureChange
      ? { confirm_structure_change: true }
      : undefined,
    body,
  });
  return unwrap(result, (data) => zCatalogTable.parse(data));
}

export async function updateCatalogTable(input: {
  catalogId: string;
  tableId: string;
  body: PatchCatalogTableBody;
  rowVersion: number;
}): Promise<CatalogTable> {
  configureApiClient();
  const result = await catalogTablesPatch({
    path: { catalogId: input.catalogId, tableId: input.tableId },
    body: input.body,
    headers: ifMatchHeaders(input.rowVersion),
  });
  return unwrap(result, (data) => zCatalogTable.parse(data));
}

export async function archiveCatalogTable(input: {
  catalogId: string;
  tableId: string;
  rowVersion?: number;
}): Promise<void> {
  configureApiClient();
  const result = await catalogTablesArchive({
    path: { catalogId: input.catalogId, tableId: input.tableId },
    ...(input.rowVersion !== undefined
      ? { headers: ifMatchHeaders(input.rowVersion) }
      : {}),
  });
  if (result.error) {
    throw toCatalogsApiErrorFromResult(result);
  }
}
