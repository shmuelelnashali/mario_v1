import "server-only";

import { ConflictError, NotFoundError, ValidationError } from "@/core/errors";
import { withManageUow } from "@/core/db/uow";
import { createSystemId } from "@/core/ids";
import { physicalColumnNameProblem } from "@/core/physical";
import { linkDefaultRequired } from "@/modules/rules/public";

import { assertNoFieldCycle } from "./hierarchy";
import * as repository from "../repository";
import type { TableFieldRow } from "../repository";
import {
  parseTypeParams,
  type CreateTableFieldBody,
  type PatchTableFieldBody,
  type TableFieldDto,
} from "../schemas";
import { isValidValueForType } from "./field-types";
import { isUniqueViolation, throwStaleWrite, toTableFieldDto } from "./shared";

export type DepthInfo = {
  parentFieldId: string | null;
  depth: number;
  parentDepth: number;
};

async function resolveParentDepth(input: {
  catalogId: string;
  catalogTableId: string;
  parentFieldId: string;
  fillMode: string;
  cycleFieldId: string;
}): Promise<DepthInfo> {
  const { catalogId, catalogTableId, parentFieldId, fillMode, cycleFieldId } =
    input;
  const parent = await repository.findTableFieldById(parentFieldId);
  if (
    !parent ||
    parent.catalog_id !== catalogId ||
    parent.catalog_table_id !== catalogTableId
  ) {
    throw new ValidationError("Parent field must be in the same table", [
      { path: "parent_field_id", message: "Invalid parent" },
    ]);
  }
  if (parent.fill_mode !== "options" || fillMode !== "options") {
    throw new ValidationError("Parent and child fields must use options", [
      { path: "fill_mode", message: "Required for hierarchy" },
    ]);
  }
  const siblings = await repository.listFieldsForTable({
    catalogId,
    catalogTableId,
  });
  assertNoFieldCycle(
    siblings.map((f) => ({ id: f.id, parentFieldId: f.parent_field_id })),
    cycleFieldId,
    parentFieldId,
  );
  return {
    parentFieldId,
    depth: parent.depth + 1,
    parentDepth: parent.depth,
  };
}

export async function resolveParentDepthForCreate(input: {
  catalogId: string;
  catalogTableId: string;
  parentFieldId: string;
  fillMode: string;
}): Promise<DepthInfo> {
  return resolveParentDepth({ ...input, cycleFieldId: "new" });
}

export async function resolvePatchDepthInfo(input: {
  catalogId: string;
  fieldId: string;
  parentFieldId: string | null | undefined;
  fillMode: string;
  catalogTableId: string;
  existing: TableFieldRow;
}): Promise<DepthInfo> {
  if (input.parentFieldId === undefined) {
    return {
      parentFieldId: input.existing.parent_field_id,
      depth: input.existing.depth,
      parentDepth: input.existing.parent_depth,
    };
  }
  if (!input.parentFieldId) {
    return { parentFieldId: null, depth: 0, parentDepth: -1 };
  }
  return resolveParentDepth({
    catalogId: input.catalogId,
    catalogTableId: input.catalogTableId,
    parentFieldId: input.parentFieldId,
    fillMode: input.fillMode,
    cycleFieldId: input.fieldId,
  });
}

export async function assertValuesFitNewType(
  fieldId: string,
  dataType: TableFieldRow["data_type"],
  typeParams: Record<string, unknown>,
): Promise<void> {
  const values = await repository.listValuesForField(fieldId);
  const invalid = values.filter(
    (value) => !isValidValueForType(value.code, dataType, typeParams),
  );
  if (invalid.length > 0) {
    // Report every offending code so the UI can list them all at once.
    throw new ValidationError(
      "Existing value codes invalid for new type",
      invalid.map((value) => ({
        path: "data_type",
        message: `Invalid code: ${value.code}`,
      })),
    );
  }
}

export async function requireUsableFieldDefinition(fieldDefinitionId: string) {
  const fieldDef = await repository.findFieldDefinitionById(fieldDefinitionId);
  if (!fieldDef) {
    throw new NotFoundError("Field definition not found");
  }
  if (fieldDef.status === "approved") {
    return fieldDef;
  }
  throw new ValidationError("Field definition is not usable", [
    { path: "field_definition_id", message: "Must be approved" },
  ]);
}

export async function assertChildrenAllowFillMode(input: {
  catalogId: string;
  catalogTableId: string;
  fieldId: string;
  fillMode: string;
}): Promise<void> {
  const { catalogId, catalogTableId, fieldId, fillMode } = input;
  const children = (
    await repository.listFieldsForTable({ catalogId, catalogTableId })
  ).filter((f) => f.parent_field_id === fieldId);
  if (children.length > 0 && fillMode !== "options") {
    throw new ValidationError("Fields with children must use options", [
      { path: "fill_mode", message: "Required" },
    ]);
  }
}

export function assertIdentityPatchAllowed(
  existing: TableFieldRow,
  body: PatchTableFieldBody,
): void {
  if (!existing.is_id) return;
  if (
    body.data_type !== undefined ||
    body.fill_mode !== undefined ||
    body.parent_field_id !== undefined
  ) {
    throw new ConflictError("Identity field type/parent cannot change");
  }
}

/**
 * The target database takes names of up to 30 characters, and changing a
 * column's type there goes through a copy of it named `<COLUMN>_TEMP`.
 */
const PHYSICAL_NAME_MAX = 30 - "_TEMP".length;

/**
 * The work table and the target table get a column per physical_name: reject
 * unusable names at write time.
 */
function assertUsablePhysicalName(name: string): void {
  const problem =
    physicalColumnNameProblem(name) ??
    (name.length > PHYSICAL_NAME_MAX
      ? `Must be at most ${PHYSICAL_NAME_MAX} characters`
      : null);
  if (problem) {
    throw new ValidationError("Invalid physical_name", [
      { path: "physical_name", message: problem },
    ]);
  }
}

export async function insertTableFieldRow(input: {
  catalogId: string;
  body: CreateTableFieldBody;
  fieldDefKey: string;
  typeParams: Record<string, unknown>;
  fillMode: TableFieldRow["fill_mode"];
  depthInfo: DepthInfo;
}): Promise<TableFieldDto> {
  assertUsablePhysicalName(input.body.physical_name ?? input.fieldDefKey);
  try {
    // A new field starts required; the two commit together.
    const row = await withManageUow(async (tx) => {
      const field = await repository.insertTableField(
        {
          id: createSystemId("TFD"),
          catalogId: input.catalogId,
          catalogTableId: input.body.catalog_table_id,
          fieldDefinitionId: input.body.field_definition_id,
          dataType: input.body.data_type,
          typeParams: input.typeParams,
          physicalName: input.body.physical_name ?? input.fieldDefKey,
          fillMode: input.fillMode,
          isId: false,
          sortOrder: input.body.sort_order ?? 0,
          parentFieldId: input.depthInfo.parentFieldId,
          depth: input.depthInfo.depth,
          parentDepth: input.depthInfo.parentDepth,
        },
        tx,
      );
      await linkDefaultRequired(
        { catalogId: input.catalogId, tableFieldId: field.id },
        tx,
      );
      return field;
    });
    return toTableFieldDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Field already exists on this table", [
        { path: "field_definition_id", message: "Already in this table" },
      ]);
    }
    throw error;
  }
}

export async function applyTableFieldPatchUpdate(input: {
  fieldId: string;
  expectedRowVersion: number;
  body: PatchTableFieldBody;
  typeParams: Record<string, unknown>;
  depthInfo: DepthInfo;
}): Promise<TableFieldDto> {
  const hasTypeChange =
    input.body.type_params !== undefined || input.body.data_type !== undefined;
  if (input.body.physical_name !== undefined) {
    assertUsablePhysicalName(input.body.physical_name);
  }
  const row = await repository.updateTableField({
    id: input.fieldId,
    expectedRowVersion: input.expectedRowVersion,
    dataType: input.body.data_type,
    typeParams: hasTypeChange ? input.typeParams : undefined,
    physicalName: input.body.physical_name,
    fillMode: input.body.fill_mode,
    sortOrder: input.body.sort_order,
    parentFieldId:
      input.body.parent_field_id !== undefined
        ? input.depthInfo.parentFieldId
        : undefined,
    depth:
      input.body.parent_field_id !== undefined
        ? input.depthInfo.depth
        : undefined,
    parentDepth:
      input.body.parent_field_id !== undefined
        ? input.depthInfo.parentDepth
        : undefined,
  });
  if (!row) throwStaleWrite();
  return toTableFieldDto(row);
}

export function resolvePatchTypeParams(
  body: PatchTableFieldBody,
  existing: TableFieldRow,
): {
  dataType: TableFieldRow["data_type"];
  typeParams: Record<string, unknown>;
} {
  const dataType = body.data_type ?? existing.data_type;
  const typeParams =
    body.type_params !== undefined || body.data_type !== undefined
      ? parseTypeParams(dataType, body.type_params ?? existing.type_params)
      : existing.type_params;
  return { dataType, typeParams };
}
