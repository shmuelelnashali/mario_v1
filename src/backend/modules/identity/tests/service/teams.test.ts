import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  isTeamMember: vi.fn(),
  membershipHasAction: vi.fn(),
  upsertTeamMemberPermission: vi.fn(),
  deleteTeamMemberPermission: vi.fn(),
  listTeams: vi.fn(),
  listTeamsByIds: vi.fn(),
  findTeamById: vi.fn(),
  insertTeam: vi.fn(),
  updateTeamName: vi.fn(),
  deleteTeam: vi.fn(),
  findUserById: vi.fn(),
  upsertTeamMember: vi.fn(),
  deleteTeamMember: vi.fn(),
  upsertTeamCatalog: vi.fn(),
  deleteTeamCatalog: vi.fn(),
  listMembersForTeam: vi.fn(),
  listCatalogsForTeam: vi.fn(),
}));

vi.mock("../../repository", () => repository);

vi.mock("../../service/require-user", () => ({
  requireUserFromRequest: vi.fn(),
}));

vi.mock("../../service/authz", () => ({
  loadAuthzSnapshotForUser: vi.fn(),
}));

import { ForbiddenError, NotFoundError } from "@/core/errors";
import { requireUserFromRequest } from "../../service/require-user";
import { loadAuthzSnapshotForUser } from "../../service/authz";
import type { AuthzSnapshot, ParticularAction } from "../../service/policy";
import {
  getTeam,
  listTeamCatalogs,
  listTeamMembers,
  listTeams,
  putTeamMember,
  putTeamMemberPermission,
} from "../../service/teams";

function managerActor() {
  return {
    id: "USR-1",
    email: "a@example.com",
    displayName: "A",
    isSuperAdmin: false,
    tokenVersion: 0,
    disabledAt: null,
  };
}

function managerSnap(): AuthzSnapshot {
  return {
    user: managerActor(),
    global: new Set(),
    membershipPermissions: new Map([
      ["TEM-A", new Set<ParticularAction>(["manage_permissions"])],
    ]),
    teamsForCatalog: new Map(),
    catalogIds: new Set(),
  };
}

describe("identity teams service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("forbids manage_permissions on team A from changing team B", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    repository.isTeamMember
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    repository.membershipHasAction.mockResolvedValue(false);

    await expect(
      putTeamMemberPermission(new Request("http://localhost/"), {
        teamId: "TEM-B",
        targetUserId: "USR-2",
        action: "upload",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(repository.upsertTeamMemberPermission).not.toHaveBeenCalled();
  });

  it("allows a team permission manager to grant on the same team", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    repository.isTeamMember.mockResolvedValue(true);
    repository.membershipHasAction.mockResolvedValue(true);
    repository.upsertTeamMemberPermission.mockResolvedValue(undefined);

    await putTeamMemberPermission(new Request("http://localhost/"), {
      teamId: "TEM-A",
      targetUserId: "USR-2",
      action: "upload",
    });
    expect(repository.upsertTeamMemberPermission).toHaveBeenCalledWith(
      expect.objectContaining({
        teamId: "TEM-A",
        userId: "USR-2",
        action: "upload",
        grantedBy: "USR-1",
      }),
    );
  });

  it("lists only managed teams for a permission manager", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(managerSnap());
    repository.listTeamsByIds.mockResolvedValue([
      {
        id: "TEM-A",
        name: "Alpha",
        created_at: new Date("2024-01-01T00:00:00.000Z"),
        updated_at: new Date("2024-01-01T00:00:00.000Z"),
      },
    ]);

    const teams = await listTeams(new Request("http://localhost/api/teams"));
    expect(repository.listTeamsByIds).toHaveBeenCalledWith(["TEM-A"]);
    expect(teams).toEqual([
      expect.objectContaining({ id: "TEM-A", name: "Alpha" }),
    ]);
  });

  it("hides teams outside manager scope on getTeam", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(managerSnap());
    await expect(
      getTeam(new Request("http://localhost/api/teams/TEM-B"), "TEM-B"),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(repository.findTeamById).not.toHaveBeenCalled();
  });

  it("forbids putting a member on a team outside manager scope", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(managerSnap());
    await expect(
      putTeamMember(new Request("http://localhost/"), {
        teamId: "TEM-B",
        userId: "USR-2",
        title: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(repository.upsertTeamMember).not.toHaveBeenCalled();
  });

  it("allows putting a member on a managed team", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(managerSnap());
    repository.findTeamById.mockResolvedValue({
      id: "TEM-A",
      name: "Alpha",
      created_at: new Date(),
      updated_at: new Date(),
    });
    repository.findUserById.mockResolvedValue({
      id: "USR-2",
      email: "b@example.com",
      password_hash: "x",
      display_name: "B",
      is_super_admin: false,
      token_version: 0,
      disabled_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await putTeamMember(new Request("http://localhost/"), {
      teamId: "TEM-A",
      userId: "USR-2",
      title: "Lead",
    });
    expect(repository.upsertTeamMember).toHaveBeenCalledWith({
      teamId: "TEM-A",
      userId: "USR-2",
      title: "Lead",
    });
  });

  it("hides members of teams outside manager scope", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(managerSnap());
    await expect(
      listTeamMembers(new Request("http://localhost/"), "TEM-B"),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(repository.listMembersForTeam).not.toHaveBeenCalled();
  });

  it("lists members for a managed team", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(managerSnap());
    repository.findTeamById.mockResolvedValue({
      id: "TEM-A",
      name: "Alpha",
      created_at: new Date(),
      updated_at: new Date(),
    });
    repository.listMembersForTeam.mockResolvedValue([
      {
        user_id: "USR-2",
        email: "b@example.com",
        display_name: "B",
        title: null,
        action: "upload",
      },
      {
        user_id: "USR-2",
        email: "b@example.com",
        display_name: "B",
        title: null,
        action: "publish",
      },
    ]);

    const members = await listTeamMembers(
      new Request("http://localhost/"),
      "TEM-A",
    );
    expect(members).toEqual([
      {
        user_id: "USR-2",
        email: "b@example.com",
        display_name: "B",
        title: null,
        permissions: ["upload", "publish"],
      },
    ]);
  });

  it("lets a team member list catalogs without manage_permissions", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue({
      ...managerActor(),
      id: "USR-member",
    });
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue({
      user: { ...managerActor(), id: "USR-member", isSuperAdmin: false },
      global: new Set(),
      membershipPermissions: new Map([
        ["TEM-A", new Set<ParticularAction>(["upload"])],
      ]),
      teamsForCatalog: new Map(),
      catalogIds: new Set(),
    });
    repository.isTeamMember.mockResolvedValue(true);
    repository.findTeamById.mockResolvedValue({
      id: "TEM-A",
      name: "Alpha",
      created_at: new Date(),
      updated_at: new Date(),
    });
    repository.listCatalogsForTeam.mockResolvedValue([
      { catalog_id: "CAT-1", name: "G1" },
    ]);

    const catalogs = await listTeamCatalogs(
      new Request("http://localhost/"),
      "TEM-A",
    );
    expect(catalogs).toEqual([{ catalog_id: "CAT-1", name: "G1" }]);
  });
});
