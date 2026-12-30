import type { MeResponse } from "../api/me-api";

/** SA or any membership with `manage_permissions` — matches server users-admin scope. */
export function canAccessUsersAdmin(me: MeResponse | undefined): boolean {
  if (!me) {
    return false;
  }
  if (me.is_super_admin) {
    return true;
  }
  return me.memberships.some((membership) =>
    membership.permissions.includes("manage_permissions"),
  );
}

/** Team ids where the actor may manage permissions (empty for SA — use API lists). */
export function managedPermissionTeamIds(
  me: MeResponse | undefined,
): readonly string[] {
  if (!me || me.is_super_admin) {
    return [];
  }
  return me.memberships
    .filter((membership) =>
      membership.permissions.includes("manage_permissions"),
    )
    .map((membership) => membership.team_id);
}
