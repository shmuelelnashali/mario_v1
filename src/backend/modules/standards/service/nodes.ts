import "server-only";

import { ConflictError, NotFoundError, ValidationError } from "@/core/errors";
import { createSystemId } from "@/core/ids";

import * as repository from "../repository";
import type { TableFieldRow } from "../repository";
import type {
  CreateTableFieldNodeBody,
  PatchTableFieldNodeBody,
  TableFieldNodeDto,
} from "../schemas";
import {
  assertCanEditCatalogSchema,
  assertCanViewCatalog,
  isUniqueViolation,
  requireActor,
  requireIfMatch,
  throwStaleWrite,
  toTableFieldNodeDto,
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

type ParentLink = { parentFieldId: string | null; parentNodeId: string | null };

async function resolveParentForCreate(
  field: TableFieldRow,
  bodyParentNodeId: string | null | undefined,
): Promise<ParentLink> {
  const parentNodeId = bodyParentNodeId ?? null;
  if (!parentNodeId) {
    return { parentFieldId: null, parentNodeId: null };
  }
  if (!field.parent_field_id) {
    throw new ValidationError("Root fields cannot have parent nodes", [
      { path: "parent_node_id", message: "Not allowed" },
    ]);
  }
  const parentNode = await repository.findNodeById(parentNodeId);
  if (!parentNode || parentNode.table_field_id !== field.parent_field_id) {
    throw new ValidationError("Parent node must belong to parent field", [
      { path: "parent_node_id", message: "Invalid parent" },
    ]);
  }
  return { parentFieldId: field.parent_field_id, parentNodeId };
}

async function resolveParentForPatch(
  field: TableFieldRow,
  bodyParentNodeId: string | null,
): Promise<ParentLink> {
  if (!bodyParentNodeId) {
    return { parentFieldId: null, parentNodeId: null };
  }
  if (!field.parent_field_id) {
    throw new ValidationError("Root fields cannot have parent nodes", [
      { path: "parent_node_id", message: "Not allowed" },
    ]);
  }
  const parentNode = await repository.findNodeById(bodyParentNodeId);
  if (!parentNode || parentNode.table_field_id !== field.parent_field_id) {
    throw new ValidationError("Parent node must belong to parent field", [
      { path: "parent_node_id", message: "Invalid parent" },
    ]);
  }
  return {
    parentFieldId: field.parent_field_id,
    parentNodeId: bodyParentNodeId,
  };
}

export async function listTableFieldNodes(
  request: Request,
  input: { catalogId: string; fieldId: string },
): Promise<TableFieldNodeDto[]> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);
  await requireFieldInCatalog(input.catalogId, input.fieldId);
  const rows = await repository.listNodesForField(input.fieldId);
  return rows.map(toTableFieldNodeDto);
}

export async function createTableFieldNode(
  request: Request,
  input: {
    catalogId: string;
    fieldId: string;
    body: CreateTableFieldNodeBody;
  },
): Promise<TableFieldNodeDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  const field = await requireFieldInCatalog(input.catalogId, input.fieldId);
  if (field.fill_mode !== "options") {
    throw new ValidationError("Nodes only allowed on options fields", [
      { path: "table_field_id", message: "fill_mode must be options" },
    ]);
  }
  const value = await repository.findValueById(input.body.value_id);
  if (!value || value.table_field_id !== input.fieldId) {
    throw new ValidationError("Value must belong to this field", [
      { path: "value_id", message: "Invalid" },
    ]);
  }

  const { parentFieldId, parentNodeId } = await resolveParentForCreate(
    field,
    input.body.parent_node_id,
  );

  try {
    const row = await repository.insertNode({
      id: createSystemId("TFN"),
      tableFieldId: input.fieldId,
      valueId: input.body.value_id,
      parentFieldId,
      parentNodeId,
      sortOrder: input.body.sort_order ?? 0,
    });
    return toTableFieldNodeDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Node already exists under this parent", [
        { path: "value_id", message: "Already under this parent" },
      ]);
    }
    throw error;
  }
}

export async function patchTableFieldNode(
  request: Request,
  input: {
    catalogId: string;
    fieldId: string;
    nodeId: string;
    body: PatchTableFieldNodeBody;
  },
): Promise<TableFieldNodeDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  const expected = requireIfMatch(request);
  const field = await requireFieldInCatalog(input.catalogId, input.fieldId);
  const existing = await repository.findNodeById(input.nodeId);
  if (!existing || existing.table_field_id !== input.fieldId) {
    throw new NotFoundError("Node not found");
  }

  let parentFieldId = existing.parent_field_id;
  let parentNodeId = existing.parent_node_id;
  if (input.body.parent_node_id !== undefined) {
    const resolved = await resolveParentForPatch(
      field,
      input.body.parent_node_id,
    );
    parentFieldId = resolved.parentFieldId;
    parentNodeId = resolved.parentNodeId;
  }

  try {
    const row = await repository.updateNode({
      id: input.nodeId,
      expectedRowVersion: expected,
      parentFieldId:
        input.body.parent_node_id !== undefined ? parentFieldId : undefined,
      parentNodeId:
        input.body.parent_node_id !== undefined ? parentNodeId : undefined,
      sortOrder: input.body.sort_order,
    });
    if (!row) throwStaleWrite();
    return toTableFieldNodeDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Node already exists under this parent", [
        { path: "value_id", message: "Already under this parent" },
      ]);
    }
    throw error;
  }
}

export async function deleteTableFieldNode(
  request: Request,
  input: {
    catalogId: string;
    fieldId: string;
    nodeId: string;
  },
): Promise<void> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  const expected = requireIfMatch(request);
  await requireFieldInCatalog(input.catalogId, input.fieldId);
  const existing = await repository.findNodeById(input.nodeId);
  if (!existing || existing.table_field_id !== input.fieldId) {
    throw new NotFoundError("Node not found");
  }
  const isDeleted = await repository.deleteNode({
    nodeId: input.nodeId,
    expectedRowVersion: expected,
  });
  if (!isDeleted) throwStaleWrite();
}
