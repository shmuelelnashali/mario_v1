import "server-only";

import { isUniqueViolation } from "@/core/db/pg-errors";
import {
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
  UnauthorizedError,
  ValidationError,
} from "@/core/errors";
import { parseIfMatchRowVersion } from "@/core/http/if-match";
import {
  assertCanWithSnapshot,
  type AuthzSnapshot,
} from "@/modules/identity/public";

import * as repository from "../repository";
import type { CatalogDto, CatalogTableDto } from "../schemas";

export { isUniqueViolation };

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

export function assertCanCreateCatalog(snap: AuthzSnapshot): void {
  if (snap.user.isSuperAdmin) {
    return;
  }
  if (snap.user.disabledAt) {
    throw new UnauthorizedError("Account disabled");
  }
  throw new ForbiddenError("Super Admin required");
}

/** Optional OCC for archive-style writes (header may be omitted). */
export function optionalIfMatch(request: Request): number | undefined {
  const raw = request.headers.get("if-match");
  if (raw === null || raw.trim() === "") {
    return undefined;
  }
  return parseRequiredIfMatchValue(raw);
}

/** `?include_archived=true` (OpenAPI enum `true|false`); anything else means active only. */
export function shouldIncludeArchived(request: Request): boolean {
  return new URL(request.url).searchParams.get("include_archived") === "true";
}

/** Required OCC for PATCH — If-Match must match row_version. */
export function requireIfMatch(request: Request): number {
  const raw = request.headers.get("if-match");
  if (raw === null || raw.trim() === "") {
    throw new ValidationError("If-Match header is required", [
      { path: "If-Match", message: "Required" },
    ]);
  }
  return parseRequiredIfMatchValue(raw);
}

function parseRequiredIfMatchValue(raw: string): number {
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

export async function toCatalogDto(
  row: repository.CatalogRow,
): Promise<CatalogDto> {
  const [tableCount, teamMap] = await Promise.all([
    repository.countActiveTablesForCatalog(row.id),
    repository.listTeamRefsForCatalogs([row.id]),
  ]);
  return {
    id: row.id,
    key: row.key,
    alias: row.alias,
    display_name: row.display_name,
    description: row.description,
    is_active: row.is_active,
    teams: teamMap.get(row.id) ?? [],
    table_count: tableCount,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
    row_version: row.row_version,
  };
}

export async function toCatalogDtoList(
  rows: readonly repository.CatalogRow[],
): Promise<CatalogDto[]> {
  if (rows.length === 0) {
    return [];
  }
  const ids = rows.map((row) => row.id);
  const teamMap = await repository.listTeamRefsForCatalogs(ids);
  const counts = await Promise.all(
    ids.map(
      async (id) =>
        [id, await repository.countActiveTablesForCatalog(id)] as const,
    ),
  );
  const countMap = new Map(counts);
  return rows.map((row) => ({
    id: row.id,
    key: row.key,
    alias: row.alias,
    display_name: row.display_name,
    description: row.description,
    is_active: row.is_active,
    teams: teamMap.get(row.id) ?? [],
    table_count: countMap.get(row.id) ?? 0,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
    row_version: row.row_version,
  }));
}

export function toCatalogTableDto(
  row: repository.CatalogTableRow,
): CatalogTableDto {
  return {
    id: row.id,
    catalog_id: row.catalog_id,
    key: row.key,
    alias: row.alias,
    display_name: row.display_name,
    description: row.description,
    sde_owner: row.sde_owner,
    sde_password: row.sde_password,
    is_active: row.is_active,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
    row_version: row.row_version,
  };
}

export async function requireActiveCatalog(
  catalogId: string,
): Promise<repository.CatalogRow> {
  const row = await repository.findCatalogById(catalogId);
  if (!row || !row.is_active) {
    throw new NotFoundError("Catalog not found");
  }
  return row;
}

// One shared implementation (identity); re-exported so call sites stay unchanged.
export { assertCanViewCatalog, requireActor } from "@/modules/identity/public";
