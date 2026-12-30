import "server-only";

import { ConflictError, NotFoundError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { withManageUow } from "@/core/db/uow";
import { ensureIdentityFieldForTable } from "@/modules/standards/public";

import * as repository from "../repository";
import type {
  CreateCatalogTableBody,
  CatalogTableDto,
  PatchCatalogTableBody,
} from "../schemas";
import {
  assertCanEditCatalogSchema,
  assertCanViewCatalog,
  isUniqueViolation,
  optionalIfMatch,
  requireActiveCatalog,
  requireActor,
  requireIfMatch,
  shouldIncludeArchived,
  throwStaleWrite,
  toCatalogTableDto,
} from "./shared";

export async function listCatalogTables(
  request: Request,
  catalogId: string,
): Promise<CatalogTableDto[]> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, catalogId);
  const catalog = await repository.findCatalogById(catalogId);
  if (!catalog) {
    throw new NotFoundError("Catalog not found");
  }
  const rows = await repository.listTablesForCatalog({
    catalogId,
    includeArchived: shouldIncludeArchived(request),
  });
  return rows.map(toCatalogTableDto);
}

export async function createCatalogTable(
  request: Request,
  input: {
    catalogId: string;
    body: CreateCatalogTableBody;
    isStructureConfirmed?: boolean;
  },
): Promise<CatalogTableDto> {
  const { catalogId, body, isStructureConfirmed = false } = input;
  const { user, snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, catalogId);
  await requireActiveCatalog(catalogId);
  if (
    !isStructureConfirmed &&
    (await repository.countDatasetsForCatalog(catalogId)) > 0
  ) {
    throw new ConflictError(
      "The catalog has datasets; adding a table may affect them. Confirm to continue.",
      [{ path: "confirm_structure_change", message: "datasets_exist" }],
    );
  }
  try {
    const row = await withManageUow(async (tx) => {
      const inserted = await repository.insertTable(
        {
          id: createSystemId("CTB"),
          catalogId,
          key: body.key,
          alias: body.alias.trim(),
          displayName: body.display_name.trim(),
          description: body.description ?? null,
          sdeOwner: body.sde_owner ?? "",
          sdePassword: body.sde_password ?? "",
        },
        tx,
      );
      await ensureIdentityFieldForTable({
        catalogId,
        table: {
          id: inserted.id,
          key: inserted.key,
          displayName: inserted.display_name,
        },
        actorUserId: user.id,
        client: tx,
      });
      return inserted;
    });
    return toCatalogTableDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Table key already exists in this catalog");
    }
    throw error;
  }
}

export async function patchCatalogTable(
  request: Request,
  input: { catalogId: string; tableId: string; body: PatchCatalogTableBody },
): Promise<CatalogTableDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireActiveCatalog(input.catalogId);
  const existing = await repository.findTable({
    catalogId: input.catalogId,
    tableId: input.tableId,
  });
  if (!existing || !existing.is_active) {
    throw new NotFoundError("Table not found");
  }
  const expectedRowVersion = requireIfMatch(request);
  const row = await repository.updateTable({
    catalogId: input.catalogId,
    tableId: input.tableId,
    expectedRowVersion,
    alias: input.body.alias?.trim(),
    displayName: input.body.display_name?.trim(),
    sdeOwner: input.body.sde_owner,
    sdePassword: input.body.sde_password,
    description: input.body.description,
  });
  if (!row) {
    throwStaleWrite();
  }
  return toCatalogTableDto(row);
}

export async function archiveCatalogTable(
  request: Request,
  input: { catalogId: string; tableId: string },
): Promise<void> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireActiveCatalog(input.catalogId);
  const existing = await repository.findTable({
    catalogId: input.catalogId,
    tableId: input.tableId,
  });
  if (!existing || !existing.is_active) {
    throw new NotFoundError("Table not found");
  }
  const expectedRowVersion = optionalIfMatch(request);
  const row = await repository.archiveTable({
    catalogId: input.catalogId,
    tableId: input.tableId,
    expectedRowVersion,
  });
  if (!row) {
    if (expectedRowVersion !== undefined) {
      throwStaleWrite();
    }
    throw new NotFoundError("Table not found");
  }
}
