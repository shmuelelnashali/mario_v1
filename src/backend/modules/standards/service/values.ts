import "server-only";

import { ConflictError, NotFoundError, ValidationError } from "@/core/errors";
import { createSystemId } from "@/core/ids";

import * as repository from "../repository";
import type {
  CreateTableFieldValueBody,
  PatchTableFieldValueBody,
  TableFieldValueDto,
} from "../schemas";
import { isValidValueForType } from "./field-types";
import {
  assertCanEditCatalogSchema,
  assertCanViewCatalog,
  isUniqueViolation,
  requireActor,
  requireIfMatch,
  throwStaleWrite,
  toTableFieldValueDto,
  requireReadableCatalog,
  requireEditableCatalog,
} from "./shared";

async function requireFieldInCatalog(catalogId: string, fieldId: string) {
  const field = await repository.findTableFieldById(fieldId);
  if (!field || field.catalog_id !== catalogId) {
    throw new NotFoundError("Table field not found");
  }
  return field;
}

export async function listTableFieldValues(
  request: Request,
  input: { catalogId: string; fieldId: string },
): Promise<TableFieldValueDto[]> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);
  await requireFieldInCatalog(input.catalogId, input.fieldId);
  const rows = await repository.listValuesForField(input.fieldId);
  return rows.map(toTableFieldValueDto);
}

export async function createTableFieldValue(
  request: Request,
  input: {
    catalogId: string;
    fieldId: string;
    body: CreateTableFieldValueBody;
  },
): Promise<TableFieldValueDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  const field = await requireFieldInCatalog(input.catalogId, input.fieldId);
  if (field.fill_mode !== "options") {
    throw new ValidationError("Values only allowed on options fields", [
      { path: "table_field_id", message: "fill_mode must be options" },
    ]);
  }
  if (
    !isValidValueForType(input.body.code, field.data_type, field.type_params)
  ) {
    throw new ValidationError("Code is invalid for field type", [
      { path: "code", message: "Invalid for data_type" },
    ]);
  }
  try {
    const row = await repository.insertValue({
      id: createSystemId("TFV"),
      tableFieldId: input.fieldId,
      code: input.body.code,
      labelHe: input.body.label_he,
    });
    return toTableFieldValueDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Value code already exists on this field", [
        { path: "code", message: "Already exists" },
      ]);
    }
    throw error;
  }
}

export async function patchTableFieldValue(
  request: Request,
  input: {
    catalogId: string;
    fieldId: string;
    valueId: string;
    body: PatchTableFieldValueBody;
  },
): Promise<TableFieldValueDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  const expected = requireIfMatch(request);
  const field = await requireFieldInCatalog(input.catalogId, input.fieldId);
  const existing = await repository.findValueById(input.valueId);
  if (!existing || existing.table_field_id !== input.fieldId) {
    throw new NotFoundError("Value not found");
  }
  const nextCode = input.body.code ?? existing.code;
  if (
    input.body.code !== undefined &&
    !isValidValueForType(nextCode, field.data_type, field.type_params)
  ) {
    throw new ValidationError("Code is invalid for field type", [
      { path: "code", message: "Invalid for data_type" },
    ]);
  }
  try {
    const row = await repository.updateValue({
      id: input.valueId,
      expectedRowVersion: expected,
      code: input.body.code,
      labelHe: input.body.label_he,
      status: input.body.status,
    });
    if (!row) throwStaleWrite();
    return toTableFieldValueDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Value code already exists on this field", [
        { path: "code", message: "Already exists" },
      ]);
    }
    throw error;
  }
}

export async function deleteTableFieldValue(
  request: Request,
  input: {
    catalogId: string;
    fieldId: string;
    valueId: string;
  },
): Promise<void> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  const expected = requireIfMatch(request);
  await requireFieldInCatalog(input.catalogId, input.fieldId);
  const existing = await repository.findValueById(input.valueId);
  if (!existing || existing.table_field_id !== input.fieldId) {
    throw new NotFoundError("Value not found");
  }
  const isDeleted = await repository.deleteValue({
    valueId: input.valueId,
    expectedRowVersion: expected,
  });
  if (!isDeleted) throwStaleWrite();
}
