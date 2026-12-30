import "server-only";

import { ConflictError, NotFoundError } from "@/core/errors";
import { createSystemId } from "@/core/ids";

import * as repository from "../repository";
import type {
  CreateCatalogBody,
  CatalogDto,
  PatchCatalogBody,
} from "../schemas";
import {
  assertCanCreateCatalog,
  assertCanEditCatalogSchema,
  assertCanViewCatalog,
  isUniqueViolation,
  optionalIfMatch,
  requireActor,
  requireIfMatch,
  shouldIncludeArchived,
  throwStaleWrite,
  toCatalogDto,
  toCatalogDtoList,
} from "./shared";

export async function listCatalogs(request: Request): Promise<CatalogDto[]> {
  const { snap } = await requireActor(request);
  const canIncludeArchived = shouldIncludeArchived(request);
  const rows = snap.user.isSuperAdmin
    ? await repository.listCatalogs({ includeArchived: canIncludeArchived })
    : await repository.listCatalogsByIds({
        ids: [...snap.catalogIds],
        includeArchived: canIncludeArchived,
      });
  return toCatalogDtoList(rows);
}

export async function createCatalog(
  request: Request,
  body: CreateCatalogBody,
): Promise<CatalogDto> {
  const { snap } = await requireActor(request);
  assertCanCreateCatalog(snap);
  try {
    const row = await repository.insertCatalog({
      id: createSystemId("CAT"),
      key: body.key,
      alias: body.alias.trim(),
      displayName: body.display_name.trim(),
      description: body.description ?? null,
    });
    return toCatalogDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Catalog key already exists");
    }
    throw error;
  }
}

export async function getCatalog(
  request: Request,
  catalogId: string,
): Promise<CatalogDto> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, catalogId);
  const row = await repository.findCatalogById(catalogId);
  if (!row) {
    throw new NotFoundError("Catalog not found");
  }
  return toCatalogDto(row);
}

export async function patchCatalog(
  request: Request,
  catalogId: string,
  body: PatchCatalogBody,
): Promise<CatalogDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, catalogId);
  const existing = await repository.findCatalogById(catalogId);
  if (!existing || !existing.is_active) {
    throw new NotFoundError("Catalog not found");
  }
  const expectedRowVersion = requireIfMatch(request);
  const row = await repository.updateCatalog({
    id: catalogId,
    expectedRowVersion,
    alias: body.alias?.trim(),
    displayName: body.display_name?.trim(),
    description: body.description,
  });
  if (!row) {
    throwStaleWrite();
  }
  return toCatalogDto(row);
}

export async function archiveCatalog(
  request: Request,
  catalogId: string,
): Promise<void> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, catalogId);
  const existing = await repository.findCatalogById(catalogId);
  if (!existing || !existing.is_active) {
    throw new NotFoundError("Catalog not found");
  }
  const expectedRowVersion = optionalIfMatch(request);
  const row = await repository.archiveCatalog({
    id: catalogId,
    expectedRowVersion,
  });
  if (!row) {
    if (expectedRowVersion !== undefined) {
      throwStaleWrite();
    }
    throw new NotFoundError("Catalog not found");
  }
}

/**
 * Hard-delete a catalog with no tables, team links or
 * datasets (those FKs are `restrict`; a dataset also owns work-PG tables that a
 * cascade would orphan). Super Admin only.
 */
export async function deleteEmptyCatalog(
  request: Request,
  catalogId: string,
): Promise<void> {
  const { snap } = await requireActor(request);
  assertCanCreateCatalog(snap);
  const existing = await repository.findCatalogById(catalogId);
  if (!existing) {
    throw new NotFoundError("Catalog not found");
  }
  const counts = await Promise.all([
    repository.countTablesForCatalog(catalogId),
    repository.countTeamLinksForCatalog(catalogId),
    repository.countDatasetsForCatalog(catalogId),
  ]);
  if (counts.some((value) => value > 0)) {
    throw new ConflictError(
      "Catalog is not empty; archive instead, or remove tables, team links and datasets first",
    );
  }
  const isDeleted = await repository.deleteCatalogById(catalogId);
  if (!isDeleted) {
    throw new NotFoundError("Catalog not found");
  }
}
