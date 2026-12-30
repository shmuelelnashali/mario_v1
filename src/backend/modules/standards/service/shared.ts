import "server-only";

import { isUniqueViolation } from "@/core/db/pg-errors";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
  UnauthorizedError,
  ValidationError,
} from "@/core/errors";
import { parseIfMatchRowVersion } from "@/core/http/if-match";
import {
  assertCanViewCatalog,
  assertCanWithSnapshot,
  canWithSnapshot,
  requireActor,
  type AuthzSnapshot,
} from "@/modules/identity/public";
import { countCatalogDatasets, getCatalogById } from "@/modules/catalog/public";

import type {
  FieldDefinitionRow,
  TableFieldNodeRow,
  TableFieldRow,
  TableFieldValueRow,
} from "../repository";
import type { FieldDefinitionDto } from "../schemas";
import type {
  TableFieldDto,
  TableFieldNodeDto,
  TableFieldValueDto,
} from "../schemas";

export { isUniqueViolation };

export function assertCanApproveStandards(snap: AuthzSnapshot): void {
  assertCanWithSnapshot(snap, {
    type: "global",
    action: "approve_field_standards",
  });
}

export function assertCanEditCatalogSchema(
  snap: AuthzSnapshot,
  catalogId: string,
): void {
  assertCanWithSnapshot(snap, {
    type: "particular",
    action: "edit_catalog_schema",
    catalogId,
  });
}

export function canApproveStandards(snap: AuthzSnapshot): boolean {
  return canWithSnapshot(snap, {
    type: "global",
    action: "approve_field_standards",
  });
}

export function requireIfMatch(request: Request): number {
  const raw = request.headers.get("if-match");
  if (raw === null || raw.trim() === "") {
    throw new ValidationError("If-Match header is required", [
      { path: "If-Match", message: "Required" },
    ]);
  }
  const version = parseIfMatchRowVersion(raw);
  if (version === undefined) {
    throw new ValidationError("If-Match must be a row_version integer", [
      { path: "If-Match", message: "Invalid" },
    ]);
  }
  return version;
}

export function throwStaleWrite(): never {
  throw new PreconditionFailedError(
    "Resource was updated by someone else; reload and retry",
  );
}

export function toFieldDefinitionDto(
  row: FieldDefinitionRow,
): FieldDefinitionDto {
  return {
    id: row.id,
    key: row.key,
    label_he: row.label_he,
    description: row.description,
    notes: row.notes,
    status: row.status,
    rejection_reason: row.rejection_reason,
    proposed_by: row.proposed_by,
    proposed_for_catalog_id: row.proposed_for_catalog_id,
    decided_by: row.decided_by,
    decided_at: row.decided_at ? row.decided_at.toISOString() : null,
    is_system: row.is_system,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
    row_version: row.row_version,
  };
}

export function canViewFieldDefinition(
  snap: AuthzSnapshot,
  row: FieldDefinitionRow,
): boolean {
  if (snap.user.isSuperAdmin || canApproveStandards(snap)) {
    return true;
  }
  if (row.status === "approved" || row.status === "retired") {
    return true;
  }
  return row.proposed_by === snap.user.id;
}

export function assertCanViewFieldDefinition(
  snap: AuthzSnapshot,
  row: FieldDefinitionRow,
): void {
  if (canViewFieldDefinition(snap, row)) {
    return;
  }
  if (snap.user.disabledAt) {
    throw new UnauthorizedError("Account disabled");
  }
  throw new ForbiddenError("Missing required permission");
}

/** Writes require an existing, non-archived catalog. */
export async function requireEditableCatalog(catalogId: string): Promise<void> {
  const catalog = await getCatalogById(catalogId);
  if (!catalog || !catalog.is_active) {
    throw new NotFoundError("Catalog not found");
  }
}

/** Only a Super Admin may write VIEW queries, and only in an active catalog. */
export async function requireCatalogViewWriter(
  request: Request,
  catalogId: string,
): Promise<AuthzSnapshot> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, catalogId);
  if (!snap.user.isSuperAdmin) {
    throw new ForbiddenError("Super Admin required");
  }
  await requireEditableCatalog(catalogId);
  return snap;
}

/**
 * Structure changes (add / remove / retype a field) can affect existing
 * datasets, whose work tables were built from the field set. The caller must
 * confirm explicitly; the change is never blocked.
 */
export async function assertStructureChangeConfirmed(
  catalogId: string,
  isConfirmed: boolean | undefined,
): Promise<void> {
  if (isConfirmed) return;
  if ((await countCatalogDatasets(catalogId)) > 0) {
    throw new ConflictError(
      "The catalog has datasets; this structure change may affect them. Confirm to continue.",
      [{ path: "confirm_structure_change", message: "datasets_exist" }],
    );
  }
}

/** Reads work for archived catalogs too. */
export async function requireReadableCatalog(catalogId: string): Promise<void> {
  const catalog = await getCatalogById(catalogId);
  if (!catalog) throw new NotFoundError("Catalog not found");
}

export function toTableFieldDto(row: TableFieldRow): TableFieldDto {
  return {
    id: row.id,
    catalog_id: row.catalog_id,
    catalog_table_id: row.catalog_table_id,
    field_definition_id: row.field_definition_id,
    data_type: row.data_type,
    type_params: row.type_params,
    physical_name: row.physical_name,
    fill_mode: row.fill_mode,
    is_id: row.is_id,
    sort_order: row.sort_order,
    parent_field_id: row.parent_field_id,
    depth: row.depth,
    row_version: row.row_version,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export function toTableFieldValueDto(
  row: TableFieldValueRow,
): TableFieldValueDto {
  return {
    id: row.id,
    table_field_id: row.table_field_id,
    code: row.code,
    label_he: row.label_he,
    status: row.status,
    row_version: row.row_version,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export function toTableFieldNodeDto(row: TableFieldNodeRow): TableFieldNodeDto {
  return {
    id: row.id,
    table_field_id: row.table_field_id,
    value_id: row.value_id,
    parent_field_id: row.parent_field_id,
    parent_node_id: row.parent_node_id,
    sort_order: row.sort_order,
    row_version: row.row_version,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

// One shared implementation (identity); re-exported so call sites stay unchanged.
export { assertCanViewCatalog, requireActor } from "@/modules/identity/public";
