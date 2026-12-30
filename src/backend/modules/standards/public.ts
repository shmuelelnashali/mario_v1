import "server-only";

import { cache } from "react";

import { getAuthzSnapshot } from "@/modules/identity/public";

export type { FieldDefinitionDto, FieldDefinitionStatus } from "./schemas";
export type {
  DataType,
  TableFieldDto,
  TableFieldNodeDto,
  TableFieldValueDto,
} from "./schemas";
export type { StandardSnapshot } from "./service/snapshot";
export { loadStandardSnapshot } from "./service/snapshot-load";
export { canAssignTable, snapshotTrees } from "./service/snapshot-trees";

import {
  findFieldDefinitionById,
  listApprovedFieldDefinitions,
} from "./repository";
import { ensureSystemApprovedField } from "./service";
import {
  findTableFieldById,
  listTableFieldsByColumn,
  type TableFieldRef,
} from "./service/table-field-ref";
import {
  applyChange,
  applyChangeUnion,
  assertNoFieldCycle,
  optionsFor,
  optionsForUnion,
  optionsUnderAncestors,
  sanitizeAssignedPath,
} from "./service/hierarchy";
import {
  isHierarchyField,
  targetTableOfTopValue,
} from "./service/hierarchy-infer";
import {
  castKind,
  convertValue,
  isValidValueForType,
} from "./service/field-types";
import { toFieldDefinitionDto } from "./service/shared";
import {
  loadCatalogViewsPage,
  type CatalogViewsPageData,
} from "./service/views-page";

/** RSC: VIEW queries of a catalog with the fields that describe them. */
export const getCatalogViewsForPage = cache(
  async (catalogId: string): Promise<CatalogViewsPageData | null> =>
    loadCatalogViewsPage(await getAuthzSnapshot(), catalogId),
);

/** Other modules: load a field definition by id (null if missing). */
export async function getFieldDefinitionById(fieldId: string) {
  const row = await findFieldDefinitionById(fieldId);
  return row ? toFieldDefinitionDto(row) : null;
}

/** Other modules: approved catalog entries only. */
export async function listApprovedFields() {
  const rows = await listApprovedFieldDefinitions();
  return rows.map(toFieldDefinitionDto);
}

/** Create or return a system-approved identity field definition. */
export { ensureSystemApprovedField };

export { findTableFieldById, listTableFieldsByColumn, type TableFieldRef };

/** When a target table is added, create its identity field (same transaction). */
export { ensureIdentityFieldForTable } from "./service/identity-fields";

/** Rebuild the work lookup tables of a catalog from its live standard. */
export { ensureStandardLookupLoaded } from "./service/work-lookup";

/** Pure hierarchy + type helpers for datasets / suggestions / validation. */
export {
  applyChange,
  applyChangeUnion,
  assertNoFieldCycle,
  castKind,
  convertValue,
  isHierarchyField,
  isValidValueForType,
  optionsFor,
  optionsForUnion,
  optionsUnderAncestors,
  sanitizeAssignedPath,
  targetTableOfTopValue,
};
export type {
  HierarchyEdge,
  HierarchyChange,
  TableTree,
  UnionOption,
} from "./service/hierarchy";

export {
  entityStatus,
  isDeadEnd,
  type EntityStatus,
} from "./service/entity-status";

export { parseIfMatchRowVersion } from "@/core/http/if-match";
export { requireIfMatch, throwStaleWrite } from "./service/shared";
