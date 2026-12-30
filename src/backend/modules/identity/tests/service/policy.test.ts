import { describe, expect, it } from "vitest";

import {
  evaluateAssertCan,
  evaluateCanAccessUsersAdmin,
  evaluateCanManageTeamMemberPermissions,
  evaluateCanManageTeamMembership,
  evaluateCanPatchUserFields,
  evaluateCanViewCatalog,
  evaluateCanViewUserDetail,
  evaluateCreateUserAuthorization,
  evaluateRevokedRefreshReuse,
  filterMembershipsToAdminScope,
  isGlobalAction,
  isParticularAction,
  narrowTeamIdsToAdminScope,
  normalizeEmail,
  resolveUsersAdminScope,
  type AuthzSnapshot,
  type AuthenticatedUser,
  type ParticularAction,
} from "../../service/policy";

function user(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: "USR-1",
    email: "a@example.com",
    displayName: "A",
    isSuperAdmin: false,
    tokenVersion: 0,
    disabledAt: null,
    ...overrides,
  };
}

function snap(overrides: Partial<AuthzSnapshot> = {}): AuthzSnapshot {
  return {
    user: user(),
    global: new Set(),
    membershipPermissions: new Map(),
    teamsForCatalog: new Map(),
    catalogIds: new Set(),
    ...overrides,
  };
}

describe("evaluateAssertCan", () => {
  it("rejects disabled users even if super admin", () => {
    const decision = evaluateAssertCan(
      snap({
        user: user({
          isSuperAdmin: true,
          disabledAt: new Date().toISOString(),
        }),
      }),
      { type: "global", action: "approve_field_standards" },
    );
    expect(decision).toBe("unauthorized");
  });

  it("allows super admin for any capability", () => {
    const decision = evaluateAssertCan(
      snap({ user: user({ isSuperAdmin: true }) }),
      {
        type: "particular",
        action: "publish",
        catalogId: "CAT-1",
      },
    );
    expect(decision).toBe("ok");
  });

  it("requires global flag for global actions", () => {
    expect(
      evaluateAssertCan(snap(), {
        type: "global",
        action: "approve_field_standards",
      }),
    ).toBe("forbidden");

    expect(
      evaluateAssertCan(
        snap({ global: new Set(["approve_field_standards"]) }),
        { type: "global", action: "approve_field_standards" },
      ),
    ).toBe("ok");
  });

  it("scopes particular actions per team membership", () => {
    const membershipPermissions = new Map<string, Set<ParticularAction>>([
      ["TEM-A", new Set<ParticularAction>(["upload"])],
      ["TEM-B", new Set<ParticularAction>(["view_datasets"])],
    ]);
    const base = snap({
      membershipPermissions,
      teamsForCatalog: new Map([
        ["CAT-A", ["TEM-A"]],
        ["CAT-B", ["TEM-B"]],
      ]),
      catalogIds: new Set(["CAT-A", "CAT-B"]),
    });

    expect(
      evaluateAssertCan(base, {
        type: "particular",
        action: "upload",
        catalogId: "CAT-A",
      }),
    ).toBe("ok");

    expect(
      evaluateAssertCan(base, {
        type: "particular",
        action: "upload",
        catalogId: "CAT-B",
      }),
    ).toBe("forbidden");

    expect(
      evaluateAssertCan(base, {
        type: "particular",
        action: "view_datasets",
        catalogId: "CAT-B",
      }),
    ).toBe("ok");
  });
});

describe("evaluateCanManageTeamMemberPermissions", () => {
  it("allows full team permission managers and super admins", () => {
    expect(
      evaluateCanManageTeamMemberPermissions({
        actor: user({ isSuperAdmin: true }),
        isActorMember: false,
        hasManagePermissions: false,
        isTargetMember: true,
      }),
    ).toBe("ok");

    expect(
      evaluateCanManageTeamMemberPermissions({
        actor: user(),
        isActorMember: true,
        hasManagePermissions: true,
        isTargetMember: true,
      }),
    ).toBe("ok");
  });

  it("forbids manage when target is not a team member (including SA)", () => {
    expect(
      evaluateCanManageTeamMemberPermissions({
        actor: user({ isSuperAdmin: true }),
        isActorMember: false,
        hasManagePermissions: false,
        isTargetMember: false,
      }),
    ).toBe("forbidden");

    expect(
      evaluateCanManageTeamMemberPermissions({
        actor: user(),
        isActorMember: true,
        hasManagePermissions: true,
        isTargetMember: false,
      }),
    ).toBe("forbidden");
  });
});

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Admin@Example.COM ")).toBe("admin@example.com");
  });
});

describe("action guards", () => {
  it("recognizes closed action enums", () => {
    expect(isGlobalAction("approve_field_standards")).toBe(true);
    expect(isGlobalAction("upload")).toBe(false);
    expect(isParticularAction("publish")).toBe(true);
    expect(isParticularAction("approve_field_standards")).toBe(false);
  });
});

describe("evaluateCanManageTeamMemberPermissions disabled", () => {
  it("rejects disabled actors", () => {
    expect(
      evaluateCanManageTeamMemberPermissions({
        actor: user({ disabledAt: new Date().toISOString() }),
        isActorMember: true,
        hasManagePermissions: true,
        isTargetMember: true,
      }),
    ).toBe("unauthorized");
  });

  it("forbids non-managers", () => {
    expect(
      evaluateCanManageTeamMemberPermissions({
        actor: user(),
        isActorMember: true,
        hasManagePermissions: false,
        isTargetMember: true,
      }),
    ).toBe("forbidden");
  });

  it("forbids manage_permissions on team A from authorizing team B", () => {
    expect(
      evaluateCanManageTeamMemberPermissions({
        actor: user(),
        isActorMember: false,
        hasManagePermissions: false,
        isTargetMember: true,
      }),
    ).toBe("forbidden");
  });
});

describe("manage_permissions is not an implicit capability grant", () => {
  it("does not let manage_permissions satisfy upload via assertCan", () => {
    const decision = evaluateAssertCan(
      snap({
        membershipPermissions: new Map([
          ["TEM-A", new Set<ParticularAction>(["manage_permissions"])],
        ]),
        teamsForCatalog: new Map([["CAT-A", ["TEM-A"]]]),
        catalogIds: new Set(["CAT-A"]),
      }),
      { type: "particular", action: "upload", catalogId: "CAT-A" },
    );
    expect(decision).toBe("forbidden");
  });
});

describe("empty catalog scope", () => {
  it("forbids particular actions when catalogIds is empty", () => {
    expect(
      evaluateAssertCan(snap({ catalogIds: new Set() }), {
        type: "particular",
        action: "view_datasets",
        catalogId: "CAT-1",
      }),
    ).toBe("forbidden");
  });
});

describe("evaluateRevokedRefreshReuse", () => {
  it("treats concurrent loser (live successor) as session expired", () => {
    expect(
      evaluateRevokedRefreshReuse({
        hasSuccessorId: true,
        successor: { revokedAt: null, replacedBySessionId: null },
      }),
    ).toBe("session_expired");
  });

  it("detects true reuse when successor was already rotated or revoked", () => {
    expect(
      evaluateRevokedRefreshReuse({
        hasSuccessorId: true,
        successor: {
          revokedAt: new Date(),
          replacedBySessionId: null,
        },
      }),
    ).toBe("reuse_detected");

    expect(
      evaluateRevokedRefreshReuse({
        hasSuccessorId: true,
        successor: {
          revokedAt: null,
          replacedBySessionId: "RSS-next",
        },
      }),
    ).toBe("reuse_detected");
  });

  it("expires when revoked without a successor pointer", () => {
    expect(
      evaluateRevokedRefreshReuse({
        hasSuccessorId: false,
        successor: null,
      }),
    ).toBe("session_expired");
  });
});

describe("evaluateCanViewCatalog", () => {
  it("allows a member of a team linked to the catalog", () => {
    expect(
      evaluateCanViewCatalog(snap({ catalogIds: new Set(["CAT-1"]) }), "CAT-1"),
    ).toBe("ok");
  });

  it("allows a super admin without membership", () => {
    expect(
      evaluateCanViewCatalog(
        snap({ user: user({ isSuperAdmin: true }) }),
        "CAT-1",
      ),
    ).toBe("ok");
  });

  it("forbids a user with no link to the catalog", () => {
    expect(
      evaluateCanViewCatalog(snap({ catalogIds: new Set(["CAT-2"]) }), "CAT-1"),
    ).toBe("forbidden");
  });

  it("rejects a disabled user even when super admin or member", () => {
    const disabledAt = new Date().toISOString();
    expect(
      evaluateCanViewCatalog(
        snap({ user: user({ isSuperAdmin: true, disabledAt }) }),
        "CAT-1",
      ),
    ).toBe("unauthorized");
    expect(
      evaluateCanViewCatalog(
        snap({ user: user({ disabledAt }), catalogIds: new Set(["CAT-1"]) }),
        "CAT-1",
      ),
    ).toBe("unauthorized");
  });
});

describe("users admin scope", () => {
  it("resolves all for super admin and teams for managers", () => {
    expect(
      resolveUsersAdminScope(snap({ user: user({ isSuperAdmin: true }) })),
    ).toEqual({ type: "all" });

    expect(resolveUsersAdminScope(snap())).toEqual({ type: "none" });

    const managed = resolveUsersAdminScope(
      snap({
        membershipPermissions: new Map([
          ["TEM-A", new Set<ParticularAction>(["manage_permissions"])],
          ["TEM-B", new Set<ParticularAction>(["upload"])],
        ]),
      }),
    );
    expect(managed).toEqual({
      type: "teams",
      teamIds: new Set(["TEM-A"]),
    });
  });

  it("gates users admin access", () => {
    expect(evaluateCanAccessUsersAdmin(snap())).toBe("forbidden");
    expect(
      evaluateCanAccessUsersAdmin(snap({ user: user({ isSuperAdmin: true }) })),
    ).toBe("ok");
    expect(
      evaluateCanAccessUsersAdmin(
        snap({
          membershipPermissions: new Map([
            ["TEM-A", new Set<ParticularAction>(["manage_permissions"])],
          ]),
        }),
      ),
    ).toBe("ok");
  });

  it("narrows team filters to scope without erroring out-of-scope ids", () => {
    expect(
      narrowTeamIdsToAdminScope({ type: "all" }, ["TEM-A", "TEM-B"]),
    ).toEqual(["TEM-A", "TEM-B"]);
    expect(narrowTeamIdsToAdminScope({ type: "all" }, [])).toBe("unscoped");
    expect(
      narrowTeamIdsToAdminScope(
        { type: "teams", teamIds: new Set(["TEM-A"]) },
        ["TEM-A", "TEM-B"],
      ),
    ).toEqual(["TEM-A"]);
    expect(
      narrowTeamIdsToAdminScope(
        { type: "teams", teamIds: new Set(["TEM-A"]) },
        ["TEM-B"],
      ),
    ).toBe("empty");
    expect(
      narrowTeamIdsToAdminScope(
        { type: "teams", teamIds: new Set(["TEM-A", "TEM-C"]) },
        [],
      ),
    ).toEqual(["TEM-A", "TEM-C"]);
  });

  it("filters memberships to admin scope", () => {
    const rows = [
      { team_id: "TEM-A", title: null },
      { team_id: "TEM-B", title: "Lead" },
    ];
    expect(filterMembershipsToAdminScope({ type: "all" }, rows)).toEqual(rows);
    expect(
      filterMembershipsToAdminScope(
        { type: "teams", teamIds: new Set(["TEM-B"]) },
        rows,
      ),
    ).toEqual([{ team_id: "TEM-B", title: "Lead" }]);
  });
});

describe("evaluateCreateUserAuthorization", () => {
  const managerScope = {
    type: "teams" as const,
    teamIds: new Set(["TEM-A"]),
  };

  it("allows SA create with optional team and SA flag", () => {
    expect(
      evaluateCreateUserAuthorization({
        actor: user({ isSuperAdmin: true }),
        scope: { type: "all" },
        teamId: undefined,
        isSuperAdminRequested: true,
      }),
    ).toEqual({
      decision: "ok",
      mode: "super_admin",
      teamId: null,
    });
  });

  it("requires in-scope team for managers and forbids SA flag", () => {
    expect(
      evaluateCreateUserAuthorization({
        actor: user(),
        scope: managerScope,
        teamId: undefined,
        isSuperAdminRequested: false,
      }),
    ).toEqual({ decision: "invalid", reason: "team_id_required" });

    expect(
      evaluateCreateUserAuthorization({
        actor: user(),
        scope: managerScope,
        teamId: "TEM-B",
        isSuperAdminRequested: false,
      }),
    ).toEqual({ decision: "forbidden" });

    expect(
      evaluateCreateUserAuthorization({
        actor: user(),
        scope: managerScope,
        teamId: "TEM-A",
        isSuperAdminRequested: true,
      }),
    ).toEqual({ decision: "forbidden" });

    expect(
      evaluateCreateUserAuthorization({
        actor: user(),
        scope: managerScope,
        teamId: "TEM-A",
        isSuperAdminRequested: false,
      }),
    ).toEqual({
      decision: "ok",
      mode: "team_manager",
      teamId: "TEM-A",
    });
  });
});

describe("evaluateCanPatchUserFields / view / membership", () => {
  const teamsScope = {
    type: "teams" as const,
    teamIds: new Set(["TEM-A"]),
  };

  it("restricts sensitive patch to SA and allows scoped display_name", () => {
    expect(
      evaluateCanPatchUserFields({
        actor: user(),
        scope: teamsScope,
        targetUserId: "USR-2",
        targetInScope: true,
        hasSensitiveFields: true,
      }),
    ).toBe("forbidden");

    expect(
      evaluateCanPatchUserFields({
        actor: user(),
        scope: teamsScope,
        targetUserId: "USR-2",
        targetInScope: true,
        hasSensitiveFields: false,
      }),
    ).toBe("ok");

    expect(
      evaluateCanPatchUserFields({
        actor: user(),
        scope: teamsScope,
        targetUserId: "USR-2",
        targetInScope: false,
        hasSensitiveFields: false,
      }),
    ).toBe("forbidden");
  });

  it("allows view for self, SA, or scoped target", () => {
    expect(
      evaluateCanViewUserDetail({
        actor: user({ id: "USR-1" }),
        scope: { type: "none" },
        targetUserId: "USR-1",
        targetInScope: false,
      }),
    ).toBe("ok");

    expect(
      evaluateCanViewUserDetail({
        actor: user(),
        scope: teamsScope,
        targetUserId: "USR-2",
        targetInScope: true,
      }),
    ).toBe("ok");

    expect(
      evaluateCanViewUserDetail({
        actor: user(),
        scope: teamsScope,
        targetUserId: "USR-2",
        targetInScope: false,
      }),
    ).toBe("forbidden");
  });

  it("allows membership manage for SA or scoped manager", () => {
    expect(
      evaluateCanManageTeamMembership({
        actor: user({ isSuperAdmin: true }),
        teamId: "TEM-X",
        scope: { type: "all" },
      }),
    ).toBe("ok");

    expect(
      evaluateCanManageTeamMembership({
        actor: user(),
        teamId: "TEM-A",
        scope: teamsScope,
      }),
    ).toBe("ok");

    expect(
      evaluateCanManageTeamMembership({
        actor: user(),
        teamId: "TEM-B",
        scope: teamsScope,
      }),
    ).toBe("forbidden");
  });
});
