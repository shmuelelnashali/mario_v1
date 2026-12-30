import "server-only";

import { ConflictError, NotFoundError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import type { AuthzSnapshot } from "@/modules/identity/public";

import { assertCanChangeKey, assertTransition } from "./field-status";
import * as repository from "../repository";
import type { FieldDefinitionRow } from "../repository";
import type {
  CreateFieldDefinitionBody,
  FieldDefinitionDto,
  PatchFieldDefinitionBody,
  RejectFieldDefinitionBody,
} from "../schemas";
import {
  assertCanApproveStandards,
  assertCanEditCatalogSchema,
  assertCanViewFieldDefinition,
  canApproveStandards,
  canViewFieldDefinition,
  isUniqueViolation,
  requireEditableCatalog,
  requireActor,
  requireIfMatch,
  throwStaleWrite,
  toFieldDefinitionDto,
} from "./shared";

export async function listFieldDefinitions(
  request: Request,
): Promise<FieldDefinitionDto[]> {
  const { snap } = await requireActor(request);
  return listVisibleFieldDefinitions(snap);
}

export async function listVisibleFieldDefinitions(
  snap: AuthzSnapshot,
): Promise<FieldDefinitionDto[]> {
  const rows =
    snap.user.isSuperAdmin || canApproveStandards(snap)
      ? await repository.listFieldDefinitions({})
      : await repository.listFieldDefinitions({
          includeProposedByOrStatuses: {
            proposedBy: snap.user.id,
            statuses: ["approved", "retired"],
          },
        });
  return rows
    .filter((row) => canViewFieldDefinition(snap, row))
    .map(toFieldDefinitionDto);
}

export async function getFieldDefinition(
  request: Request,
  fieldId: string,
): Promise<FieldDefinitionDto> {
  const { snap } = await requireActor(request);
  const row = await repository.findFieldDefinitionById(fieldId);
  if (!row) {
    throw new NotFoundError("Field definition not found");
  }
  assertCanViewFieldDefinition(snap, row);
  return toFieldDefinitionDto(row);
}

export async function createFieldDefinition(
  request: Request,
  body: CreateFieldDefinitionBody,
): Promise<FieldDefinitionDto> {
  const { user, snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, body.proposed_for_catalog_id);
  await requireEditableCatalog(body.proposed_for_catalog_id);
  try {
    const row = await repository.insertFieldDefinition({
      id: createSystemId("FLD"),
      key: body.key,
      labelHe: body.label_he,
      description: body.description ?? null,
      notes: body.notes ?? null,
      status: "proposed",
      proposedBy: user.id,
      proposedForCatalogId: body.proposed_for_catalog_id,
      isSystem: false,
    });
    return toFieldDefinitionDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Field key already exists", [
        { path: "key", message: "Already exists" },
      ]);
    }
    throw error;
  }
}

export async function patchFieldDefinition(
  request: Request,
  fieldId: string,
  body: PatchFieldDefinitionBody,
): Promise<FieldDefinitionDto> {
  const { snap } = await requireActor(request);
  const existing = await repository.findFieldDefinitionById(fieldId);
  if (!existing) {
    throw new NotFoundError("Field definition not found");
  }

  if (existing.status === "proposed" || existing.status === "rejected") {
    if (!existing.proposed_for_catalog_id) {
      throw new ConflictError("Field has no proposed_for_catalog_id");
    }
    assertCanEditCatalogSchema(snap, existing.proposed_for_catalog_id);
  } else {
    assertCanApproveStandards(snap);
  }

  assertCanChangeKey(existing.status, body.key, existing.key);
  const expectedRowVersion = requireIfMatch(request);
  try {
    const row = await repository.updateFieldDefinition({
      id: fieldId,
      expectedRowVersion,
      key: body.key,
      labelHe: body.label_he,
      description: body.description,
      notes: body.notes,
    });
    if (!row) {
      throwStaleWrite();
    }
    return toFieldDefinitionDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Field key already exists", [
        { path: "key", message: "Already exists" },
      ]);
    }
    throw error;
  }
}

async function transitionWithIfMatch(input: {
  request: Request;
  fieldId: string;
  fromStatusCheck: (status: FieldDefinitionRow["status"]) => void;
  authorize: (snap: Awaited<ReturnType<typeof requireActor>>["snap"]) => void;
  patch: Omit<
    Parameters<typeof repository.updateFieldDefinition>[0],
    "id" | "expectedRowVersion"
  > & { shouldSetDecider?: boolean };
}): Promise<FieldDefinitionDto> {
  const { user, snap } = await requireActor(input.request);
  input.authorize(snap);
  const existing = await repository.findFieldDefinitionById(input.fieldId);
  if (!existing) {
    throw new NotFoundError("Field definition not found");
  }
  input.fromStatusCheck(existing.status);
  const expectedRowVersion = requireIfMatch(input.request);
  const { shouldSetDecider, ...rest } = input.patch;
  const row = await repository.updateFieldDefinition({
    id: input.fieldId,
    expectedRowVersion,
    ...rest,
    ...(shouldSetDecider ? { decidedBy: user.id, decidedAt: new Date() } : {}),
  });
  if (!row) {
    throwStaleWrite();
  }
  return toFieldDefinitionDto(row);
}

export async function resubmitFieldDefinition(
  request: Request,
  fieldId: string,
): Promise<FieldDefinitionDto> {
  const existing = await repository.findFieldDefinitionById(fieldId);
  if (!existing) {
    throw new NotFoundError("Field definition not found");
  }
  if (!existing.proposed_for_catalog_id) {
    throw new ConflictError("Field has no proposed_for_catalog_id");
  }
  const catalogId = existing.proposed_for_catalog_id;
  await requireEditableCatalog(catalogId);

  return transitionWithIfMatch({
    request,
    fieldId,
    fromStatusCheck: (status) => assertTransition(status, "proposed"),
    authorize: (snap) => assertCanEditCatalogSchema(snap, catalogId),
    patch: {
      status: "proposed",
      rejectionReason: null,
      decidedBy: null,
      decidedAt: null,
    },
  });
}

export async function approveFieldDefinition(
  request: Request,
  fieldId: string,
): Promise<FieldDefinitionDto> {
  return transitionWithIfMatch({
    request,
    fieldId,
    fromStatusCheck: (status) => assertTransition(status, "approved"),
    authorize: assertCanApproveStandards,
    patch: {
      status: "approved",
      rejectionReason: null,
      shouldSetDecider: true,
    },
  });
}

export async function rejectFieldDefinition(
  request: Request,
  fieldId: string,
  body: RejectFieldDefinitionBody,
): Promise<FieldDefinitionDto> {
  return transitionWithIfMatch({
    request,
    fieldId,
    fromStatusCheck: (status) => assertTransition(status, "rejected"),
    authorize: assertCanApproveStandards,
    patch: {
      status: "rejected",
      rejectionReason: body.reason.trim(),
      shouldSetDecider: true,
    },
  });
}

export async function retireFieldDefinition(
  request: Request,
  fieldId: string,
): Promise<FieldDefinitionDto> {
  return transitionWithIfMatch({
    request,
    fieldId,
    fromStatusCheck: (status) => assertTransition(status, "retired"),
    authorize: assertCanApproveStandards,
    patch: { status: "retired", shouldSetDecider: true },
  });
}

/** Internal: system identity fields skip the approval workflow. */
export async function ensureSystemApprovedField(input: {
  key: string;
  labelHe: string;
  description?: string | null;
  actorUserId: string;
}): Promise<FieldDefinitionRow> {
  const existing = await repository.findFieldDefinitionByKey(input.key);
  if (existing) {
    return existing;
  }
  try {
    return await repository.insertFieldDefinition({
      id: createSystemId("FLD"),
      key: input.key,
      labelHe: input.labelHe,
      description: input.description ?? null,
      notes: null,
      status: "approved",
      proposedBy: input.actorUserId,
      proposedForCatalogId: null,
      isSystem: true,
      decidedBy: input.actorUserId,
      decidedAt: new Date(),
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await repository.findFieldDefinitionByKey(input.key);
      if (raced) {
        return raced;
      }
    }
    throw error;
  }
}
