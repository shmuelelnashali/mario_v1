import { describe, expect, it } from "vitest";

import {
  canAccessUsersAdmin,
  managedPermissionTeamIds,
} from "./users-admin-authz";
import type { MeResponse } from "../api/me-api";

function me(input: Partial<MeResponse> & Pick<MeResponse, "id">): MeResponse {
  return {
    email: "u@example.com",
    display_name: "User",
    is_super_admin: false,
    global_permissions: [],
    memberships: [],
    ...input,
  };
}

describe("canAccessUsersAdmin", () => {
  it("is false without a session", () => {
    expect(canAccessUsersAdmin(undefined)).toBe(false);
  });

  it("allows super admins", () => {
    expect(canAccessUsersAdmin(me({ id: "1", is_super_admin: true }))).toBe(
      true,
    );
  });

  it("allows holders of manage_permissions on any team", () => {
    expect(
      canAccessUsersAdmin(
        me({
          id: "1",
          memberships: [
            {
              team_id: "TEM-A",
              title: null,
              permissions: ["upload", "manage_permissions"],
            },
          ],
        }),
      ),
    ).toBe(true);
  });

  it("denies members without manage_permissions", () => {
    expect(
      canAccessUsersAdmin(
        me({
          id: "1",
          memberships: [
            { team_id: "TEM-A", title: null, permissions: ["upload"] },
          ],
        }),
      ),
    ).toBe(false);
  });
});

describe("managedPermissionTeamIds", () => {
  it("returns an empty list for super admins", () => {
    expect(
      managedPermissionTeamIds(me({ id: "1", is_super_admin: true })),
    ).toEqual([]);
  });

  it("returns only teams with manage_permissions", () => {
    expect(
      managedPermissionTeamIds(
        me({
          id: "1",
          memberships: [
            {
              team_id: "TEM-A",
              title: null,
              permissions: ["manage_permissions"],
            },
            { team_id: "TEM-B", title: null, permissions: ["upload"] },
          ],
        }),
      ),
    ).toEqual(["TEM-A"]);
  });
});
