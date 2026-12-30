import "server-only";

import { ConflictError, NotFoundError } from "@/core/errors";
import { getCatalogTable } from "@/modules/catalog/public";

import * as repository from "../repository";
import {
  parseTypeParams,
  type CreateTableFieldBody,
  type PatchTableFieldBody,
  type TableFieldDto,
} from "../schemas";
import { assertLinksFitNewType } from "./field-type-consistency";
import {
  assertCanEditCatalogSchema,
  assertCanViewCatalog,
  assertStructureChangeConfirmed,
  requireActor,
  requireIfMatch,
  throwStaleWrite,
  toTableFieldDto,
  requireReadableCatalog,
  requireEditableCatalog,
} from "./shared";
import {
  applyTableFieldPatchUpdate,
  assertChildrenAllowFillMode,
  assertIdentityPatchAllowed,
  assertValuesFitNewType,
  insertTableFieldRow,
  requireUsableFieldDefinition,
  resolveParentDepthForCreate,
  resolvePatchDepthInfo,
  resolvePatchTypeParams,
  type DepthInfo,
} from "./table-fields-helpers";

export async function listTableFields(
  request: Request,
  input: { catalogId: string; catalogTableId?: string },
): Promise<TableFieldDto[]> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);
  if (input.catalogTableId) {
    const table = await getCatalogTable(input.catalogId, input.catalogTableId);
    if (!table) {
      throw new NotFoundError("Catalog table not found");
    }
  }
  const rows = input.catalogTableId
    ? await repository.listFieldsForTable({
        catalogId: input.catalogId,
        catalogTableId: input.catalogTableId,
      })
    : await repository.listFieldsForCatalog(input.catalogId);
  return rows.map(toTableFieldDto);
}

export async function createTableField(
  request: Request,
  input: {
    catalogId: string;
    confirmStructureChange?: boolean;
    body: CreateTableFieldBody;
  },
): Promise<TableFieldDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  await assertStructureChangeConfirmed(
    input.catalogId,
    input.confirmStructureChange,
  );

  const table = await getCatalogTable(
    input.catalogId,
    input.body.catalog_table_id,
  );
  if (!table || !table.is_active) {
    throw new NotFoundError("Catalog table not found");
  }
  const fieldDef = await requireUsableFieldDefinition(
    input.body.field_definition_id,
  );

  const typeParams = parseTypeParams(
    input.body.data_type,
    input.body.type_params ?? {},
  );
  const fillMode = input.body.fill_mode ?? "manual";
  let depthInfo: DepthInfo = {
    parentFieldId: input.body.parent_field_id ?? null,
    depth: 0,
    parentDepth: -1,
  };

  if (depthInfo.parentFieldId) {
    depthInfo = await resolveParentDepthForCreate({
      catalogId: input.catalogId,
      catalogTableId: input.body.catalog_table_id,
      parentFieldId: depthInfo.parentFieldId,
      fillMode,
    });
  }

  return insertTableFieldRow({
    catalogId: input.catalogId,
    body: input.body,
    fieldDefKey: fieldDef.key,
    typeParams,
    fillMode,
    depthInfo,
  });
}

export async function patchTableField(
  request: Request,
  input: {
    catalogId: string;
    fieldId: string;
    confirmStructureChange?: boolean;
    body: PatchTableFieldBody;
  },
): Promise<TableFieldDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  const expected = requireIfMatch(request);

  const existing = await repository.findTableFieldById(input.fieldId);
  if (!existing || existing.catalog_id !== input.catalogId) {
    throw new NotFoundError("Table field not found");
  }
  assertIdentityPatchAllowed(existing, input.body);
  if (
    input.body.data_type !== undefined ||
    input.body.physical_name !== undefined ||
    input.body.fill_mode !== undefined ||
    input.body.parent_field_id !== undefined
  ) {
    await assertStructureChangeConfirmed(
      input.catalogId,
      input.confirmStructureChange,
    );
  }

  const { dataType, typeParams } = resolvePatchTypeParams(input.body, existing);

  if (
    input.body.data_type !== undefined ||
    input.body.type_params !== undefined
  ) {
    await assertValuesFitNewType(input.fieldId, dataType, typeParams);
    await assertLinksFitNewType({
      catalogId: input.catalogId,
      field: existing,
      dataType,
      typeParams,
    });
  }

  const fillMode = input.body.fill_mode ?? existing.fill_mode;
  const depthInfo = await resolvePatchDepthInfo({
    catalogId: input.catalogId,
    fieldId: input.fieldId,
    parentFieldId: input.body.parent_field_id,
    fillMode,
    catalogTableId: existing.catalog_table_id,
    existing,
  });

  await assertChildrenAllowFillMode({
    catalogId: input.catalogId,
    catalogTableId: existing.catalog_table_id,
    fieldId: input.fieldId,
    fillMode,
  });

  return applyTableFieldPatchUpdate({
    fieldId: input.fieldId,
    expectedRowVersion: expected,
    body: input.body,
    typeParams,
    depthInfo,
  });
}

export async function deleteTableField(
  request: Request,
  input: {
    catalogId: string;
    fieldId: string;
    confirmStructureChange?: boolean;
  },
): Promise<void> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  const expected = requireIfMatch(request);
  const existing = await repository.findTableFieldById(input.fieldId);
  if (!existing || existing.catalog_id !== input.catalogId) {
    throw new NotFoundError("Table field not found");
  }
  if (existing.is_id) {
    throw new ConflictError("Identity field cannot be removed");
  }
  await assertStructureChangeConfirmed(
    input.catalogId,
    input.confirmStructureChange,
  );
  const children = (
    await repository.listFieldsForTable({
      catalogId: input.catalogId,
      catalogTableId: existing.catalog_table_id,
    })
  ).filter((f) => f.parent_field_id === input.fieldId);
  if (children.length > 0) {
    throw new ConflictError("Remove child fields before deleting parent");
  }
  const isDeleted = await repository.deleteTableField({
    fieldId: input.fieldId,
    expectedRowVersion: expected,
  });
  if (!isDeleted) throwStaleWrite();
}
