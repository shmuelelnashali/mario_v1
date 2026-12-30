import { describe, expect, it } from "vitest";

import {
  canApproveFieldStandards,
  canCreateCatalog,
  canEditCatalogSchema,
} from "./catalog-authz";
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

describe("canCreateCatalog", () => {
  it("is true only for super admins", () => {
    expect(canCreateCatalog(undefined)).toBe(false);
    expect(canCreateCatalog(me({ id: "1", is_super_admin: false }))).toBe(
      false,
    );
    expect(canCreateCatalog(me({ id: "1", is_super_admin: true }))).toBe(true);
  });
});

describe("canEditCatalogSchema", () => {
  it("allows super admins regardless of teams", () => {
    expect(
      canEditCatalogSchema(me({ id: "1", is_super_admin: true }), []),
    ).toBe(true);
  });

  it("requires edit_catalog_schema on a linked team", () => {
    const user = me({
      id: "1",
      memberships: [
        {
          team_id: "TEAM-1",
          title: null,
          permissions: ["edit_catalog_schema", "view_datasets"],
        },
        {
          team_id: "TEAM-2",
          title: null,
          permissions: ["view_datasets"],
        },
      ],
    });
    expect(canEditCatalogSchema(user, [{ id: "TEAM-1" }])).toBe(true);
    expect(canEditCatalogSchema(user, [{ id: "TEAM-2" }])).toBe(false);
    expect(canEditCatalogSchema(user, [{ id: "TEAM-OTHER" }])).toBe(false);
    expect(canEditCatalogSchema(user, undefined)).toBe(false);
  });
});

describe("canApproveFieldStandards", () => {
  it("allows super admins and holders of the global permission", () => {
    expect(canApproveFieldStandards(undefined)).toBe(false);
    expect(canApproveFieldStandards(me({ id: "1" }))).toBe(false);
    expect(
      canApproveFieldStandards(me({ id: "1", is_super_admin: true })),
    ).toBe(true);
    expect(
      canApproveFieldStandards(
        me({ id: "1", global_permissions: ["approve_field_standards"] }),
      ),
    ).toBe(true);
  });
});
