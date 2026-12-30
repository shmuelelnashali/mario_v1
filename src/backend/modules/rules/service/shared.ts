import "server-only";

import { isUniqueViolation } from "@/core/db/pg-errors";
import { ForbiddenError, NotFoundError } from "@/core/errors";
import { getCatalogById } from "@/modules/catalog/public";
import {
  assertCanWithSnapshot,
  canWithSnapshot,
  type AuthzSnapshot,
} from "@/modules/identity/public";

import type { FieldRuleRow, RuleRow, TableRouteRow } from "../repository";
import type { FieldRuleDto, RuleDto, TableRouteDto } from "../schemas";

export { isUniqueViolation };
// One shared implementation (identity / standards); re-exported so call sites stay short.
export { assertCanViewCatalog, requireActor } from "@/modules/identity/public";
export { requireIfMatch, throwStaleWrite } from "@/modules/standards/public";

function canApproveStandards(snap: AuthzSnapshot): boolean {
  return canWithSnapshot(snap, {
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

/** Creating a library rule needs `edit_catalog_schema` on any accessible catalog. */
export function assertCanCreateRule(snap: AuthzSnapshot): void {
  if (snap.user.isSuperAdmin) return;
  for (const catalogId of snap.catalogIds) {
    if (
      canWithSnapshot(snap, {
        type: "particular",
        action: "edit_catalog_schema",
        catalogId,
      })
    ) {
      return;
    }
  }
  throw new ForbiddenError("Missing required permission");
}

/**
 * Editing a library rule changes every catalog that links it, so the actor
 * must edit all of them (or approve field standards).
 */
export function assertCanMutateRule(
  snap: AuthzSnapshot,
  catalogIds: readonly string[],
): void {
  if (canApproveStandards(snap)) return;
  if (catalogIds.length === 0) {
    assertCanCreateRule(snap);
    return;
  }
  for (const catalogId of catalogIds) {
    assertCanEditCatalogSchema(snap, catalogId);
  }
}

/** The catalog must exist (and be active) before its rules are written. */
export async function requireEditableCatalog(catalogId: string): Promise<void> {
  const catalog = await getCatalogById(catalogId);
  if (!catalog || !catalog.is_active) {
    throw new NotFoundError("Catalog not found");
  }
}

export async function requireReadableCatalog(catalogId: string): Promise<void> {
  const catalog = await getCatalogById(catalogId);
  if (!catalog) throw new NotFoundError("Catalog not found");
}

export function toRuleDto(row: RuleRow): RuleDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    action: row.action,
    type: row.type,
    transform_key: row.transform_key,
    default_params: row.default_params,
    applicable_types: row.applicable_types as RuleDto["applicable_types"],
    row_version: row.row_version,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export function toFieldRuleDto(row: FieldRuleRow): FieldRuleDto {
  return {
    id: row.id,
    catalog_id: row.catalog_id,
    table_field_id: row.table_field_id,
    action: row.action,
    rule_id: row.rule_id,
    source_kind: row.source_kind,
    params: row.params,
    conditions: row.conditions,
    rank: row.rank,
    write_mode: row.write_mode,
    severity: row.severity,
    is_active: row.is_active,
    row_version: row.row_version,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export function toTableRouteDto(row: TableRouteRow): TableRouteDto {
  return {
    id: row.id,
    catalog_id: row.catalog_id,
    catalog_table_id: row.catalog_table_id,
    name: row.name,
    description: row.description,
    conditions: row.conditions,
    rank: row.rank,
    is_active: row.is_active,
    row_version: row.row_version,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}
