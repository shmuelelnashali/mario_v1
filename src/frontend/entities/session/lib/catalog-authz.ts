import type { MeResponse } from "../api/me-api";

type CatalogTeamRef = { id: string };

/** Super Admin only — matches server `assertCanCreateCatalog`. */
export function canCreateCatalog(me: MeResponse | undefined): boolean {
  return Boolean(me?.is_super_admin);
}

/**
 * SA or membership with `edit_catalog_schema` on a team linked to the catalog.
 * Pass `catalog.teams` from the catalog DTO (MeResponse has no catalog ids).
 */
export function canEditCatalogSchema(
  me: MeResponse | undefined,
  catalogTeams: readonly CatalogTeamRef[] | undefined,
): boolean {
  if (!me) {
    return false;
  }
  if (me.is_super_admin) {
    return true;
  }
  if (!catalogTeams || catalogTeams.length === 0) {
    return false;
  }
  const teamIds = new Set(catalogTeams.map((team) => team.id));
  return me.memberships.some(
    (membership) =>
      teamIds.has(membership.team_id) &&
      membership.permissions.includes("edit_catalog_schema"),
  );
}

/** SA or global `approve_field_standards` — matches server field approve/reject/retire. */
export function canApproveFieldStandards(me: MeResponse | undefined): boolean {
  if (!me) {
    return false;
  }
  return (
    me.is_super_admin ||
    me.global_permissions.includes("approve_field_standards")
  );
}

/**
 * Create a global library rule: SA or `edit_catalog_schema` on any membership.
 * Matches server `assertCanCreateRule` (rules module).
 */
export function canCreateGlobalRule(me: MeResponse | undefined): boolean {
  if (!me) {
    return false;
  }
  if (me.is_super_admin) {
    return true;
  }
  return me.memberships.some((membership) =>
    membership.permissions.includes("edit_catalog_schema"),
  );
}

/**
 * Attempt in-place edit of a global rule: approvers always; otherwise creators
 * may try and the server still enforces “edit on every linked catalog”.
 */
export function canAttemptEditGlobalRule(me: MeResponse | undefined): boolean {
  return canApproveFieldStandards(me) || canCreateGlobalRule(me);
}

/** Team lead: SA or `publish` on any membership — opens the approvals page. */
export function canApproveRows(me: MeResponse | undefined): boolean {
  if (!me) {
    return false;
  }
  return (
    me.is_super_admin ||
    me.memberships.some((membership) =>
      membership.permissions.includes("publish"),
    )
  );
}
