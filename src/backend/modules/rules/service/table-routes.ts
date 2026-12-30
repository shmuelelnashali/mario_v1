import "server-only";

import { NotFoundError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { withManageUow } from "@/core/db/uow";
import {
  assertConditionValues,
  getCatalogTable,
} from "@/modules/catalog/public";

import * as repository from "../repository";
import type { TableRouteRow } from "../repository";
import type {
  CreateTableRouteBody,
  PatchTableRouteBody,
  TableRouteDto,
} from "../schemas";
import {
  assertCanEditCatalogSchema,
  assertCanViewCatalog,
  requireActor,
  requireEditableCatalog,
  requireIfMatch,
  requireReadableCatalog,
  throwStaleWrite,
  toTableRouteDto,
} from "./shared";

type CatalogScope = { catalogId: string };
type RouteScope = CatalogScope & { id: string };

export async function listTableRoutes(
  request: Request,
  input: CatalogScope,
): Promise<TableRouteDto[]> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);
  const rows = await repository.listTableRoutes(input.catalogId);
  return rows.map(toTableRouteDto);
}

export async function getTableRoute(
  request: Request,
  input: RouteScope,
): Promise<TableRouteDto> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);
  return toTableRouteDto(await requireRoute(input));
}

export async function createTableRoute(
  request: Request,
  input: CatalogScope & { body: CreateTableRouteBody },
): Promise<TableRouteDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  const { body } = input;
  await requireActiveTable(input.catalogId, body.catalog_table_id);
  assertConditionValues(body.conditions ?? []);
  const row = await withManageUow((tx) =>
    repository.insertTableRoute(
      {
        id: createSystemId("TRT"),
        catalogId: input.catalogId,
        catalogTableId: body.catalog_table_id,
        name: body.name ?? null,
        description: body.description ?? null,
        conditions: body.conditions ?? [],
        rank: body.rank ?? 0,
        isActive: body.is_active ?? true,
      },
      tx,
    ),
  );
  return toTableRouteDto(row);
}

export async function patchTableRoute(
  request: Request,
  input: RouteScope & { body: PatchTableRouteBody },
): Promise<TableRouteDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  await requireRoute(input);
  const { body } = input;
  if (body.catalog_table_id) {
    await requireActiveTable(input.catalogId, body.catalog_table_id);
  }
  if (body.conditions !== undefined) assertConditionValues(body.conditions);
  const expectedRowVersion = requireIfMatch(request);
  const row = await withManageUow((tx) =>
    repository.updateTableRoute(
      {
        id: input.id,
        catalogId: input.catalogId,
        expectedRowVersion,
        catalogTableId: body.catalog_table_id,
        name: body.name,
        description: body.description,
        conditions: body.conditions,
        rank: body.rank,
        isActive: body.is_active,
      },
      tx,
    ),
  );
  if (!row) throwStaleWrite();
  return toTableRouteDto(row);
}

export async function deleteTableRoute(
  request: Request,
  input: RouteScope,
): Promise<void> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  await requireRoute(input);
  const hasDeleted = await withManageUow((tx) =>
    repository.deleteTableRoute(input, tx),
  );
  if (!hasDeleted) throw new NotFoundError("Table route not found");
}

async function requireRoute(input: RouteScope): Promise<TableRouteRow> {
  const row = await repository.findTableRouteById(input);
  if (!row) throw new NotFoundError("Table route not found");
  return row;
}

async function requireActiveTable(
  catalogId: string,
  catalogTableId: string,
): Promise<void> {
  const table = await getCatalogTable(catalogId, catalogTableId);
  if (!table || !table.is_active) {
    throw new NotFoundError("Catalog table not found");
  }
}
