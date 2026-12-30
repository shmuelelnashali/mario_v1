import { describe, expect, it } from "vitest";

import { resolveFieldLibraryAuthz } from "./field-library-authz";
import type { Catalog } from "@/entities/catalog";
import type { MeResponse } from "@/entities/session";
import type { FieldDefinition } from "@/entities/standard";

const catalogs: Catalog[] = [
  {
    id: "CAT-TEST-1",
    key: "catalog_one",
    alias: "First Catalog",
    display_name: "Catalog One",
    description: null,
    is_active: true,
    teams: [{ id: "TEAM-1", name: "Team One" }],
    table_count: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    row_version: 1,
  },
];

const baseField: FieldDefinition = {
  id: "FLD-1",
  key: "sample",
  label_he: "Sample",
  description: null,
  notes: null,
  status: "proposed",
  rejection_reason: null,
  proposed_by: "USR-1",
  proposed_for_catalog_id: "CAT-TEST-1",
  decided_by: null,
  decided_at: null,
  is_system: false,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  row_version: 1,
};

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

describe("resolveFieldLibraryAuthz", () => {
  it("hides every action for system fields", () => {
    const authz = resolveFieldLibraryAuthz({
      field: { ...baseField, is_system: true },
      me: me({ id: "1", is_super_admin: true }),
      catalogs,
    });

    expect(authz).toMatchObject({
      shouldShowEdit: false,
      shouldShowApproveReject: false,
      shouldShowResubmit: false,
      shouldShowRetire: false,
    });
  });

  it("lets a catalog editor edit proposed and resubmit rejected fields", () => {
    const editor = me({
      id: "2",
      memberships: [
        {
          team_id: "TEAM-1",
          title: null,
          permissions: ["edit_catalog_schema"],
        },
      ],
    });

    expect(
      resolveFieldLibraryAuthz({ field: baseField, me: editor, catalogs })
        .shouldShowEdit,
    ).toBe(true);
    expect(
      resolveFieldLibraryAuthz({
        field: { ...baseField, status: "rejected" },
        me: editor,
        catalogs,
      }).shouldShowResubmit,
    ).toBe(true);
    expect(
      resolveFieldLibraryAuthz({ field: baseField, me: editor, catalogs })
        .shouldShowApproveReject,
    ).toBe(false);
  });

  it("lets an approver approve/reject and retire without catalog membership", () => {
    const approver = me({
      id: "3",
      global_permissions: ["approve_field_standards"],
    });

    expect(
      resolveFieldLibraryAuthz({ field: baseField, me: approver, catalogs }),
    ).toMatchObject({
      shouldShowApproveReject: true,
      shouldShowEdit: false,
      shouldShowRetire: false,
    });
    expect(
      resolveFieldLibraryAuthz({
        field: { ...baseField, status: "approved" },
        me: approver,
        catalogs,
      }).shouldShowRetire,
    ).toBe(true);
  });

  it("denies edit when the proposed catalog is missing from the list", () => {
    const editor = me({
      id: "4",
      memberships: [
        {
          team_id: "TEAM-1",
          title: null,
          permissions: ["edit_catalog_schema"],
        },
      ],
    });

    expect(
      resolveFieldLibraryAuthz({
        field: { ...baseField, proposed_for_catalog_id: "CAT-MISSING" },
        me: editor,
        catalogs,
      }).shouldShowEdit,
    ).toBe(false);
  });

  it("optimistically shows edit while catalogs are still loading", () => {
    const editor = me({
      id: "5",
      memberships: [
        {
          team_id: "TEAM-1",
          title: null,
          permissions: ["edit_catalog_schema"],
        },
      ],
    });

    expect(
      resolveFieldLibraryAuthz({
        field: baseField,
        me: editor,
        catalogs: [],
        isCatalogsPending: true,
      }).shouldShowEdit,
    ).toBe(true);
  });
});
