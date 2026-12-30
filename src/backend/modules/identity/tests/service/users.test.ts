import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  findUserById: vi.fn(),
  lockAndCountActiveSuperAdmins: vi.fn(),
  updateUser: vi.fn(),
  revokeAllRefreshSessionsForUser: vi.fn(),
  listUsersAdmin: vi.fn(),
  listMembershipDetailsForUsers: vi.fn(),
  listGlobalPermissionsForUsers: vi.fn(),
  isUserMemberOfAnyTeam: vi.fn(),
  findUserByEmail: vi.fn(),
  insertUser: vi.fn(),
  findTeamById: vi.fn(),
  upsertTeamMember: vi.fn(),
  upsertTeamMemberPermission: vi.fn(),
  upsertGlobalPermission: vi.fn(),
  deleteGlobalPermission: vi.fn(),
  readSortValueFromUser: vi.fn(),
}));

vi.mock("../../repository", () => repository);

vi.mock("@/core/db/uow", () => ({
  withManageUow: async <T>(fn: (client: object) => Promise<T>) => fn({}),
}));

vi.mock("../../service/require-user", () => ({
  requireUserFromRequest: vi.fn(),
}));

vi.mock("../../service/authz", () => ({
  loadAuthzSnapshotForUser: vi.fn(),
}));

vi.mock("@/core/security", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  hashPassword: vi.fn(() => Promise.resolve("hashed")),
}));

import { ConflictError, ForbiddenError, ValidationError } from "@/core/errors";
import { requireUserFromRequest } from "../../service/require-user";
import { loadAuthzSnapshotForUser } from "../../service/authz";
import type {
  AuthzSnapshot,
  GlobalAction,
  ParticularAction,
} from "../../service/policy";
import {
  createUser,
  listUsers as listUsersService,
  patchUser,
} from "../../service/users";
import {
  decodeUsersListCursor,
  encodeUsersListCursor,
} from "../../service/users-admin-shared";

function saActor() {
  return {
    id: "USR-sa",
    email: "sa@example.com",
    displayName: "SA",
    isSuperAdmin: true,
    tokenVersion: 0,
    disabledAt: null,
  };
}

function managerActor() {
  return {
    id: "USR-mgr",
    email: "mgr@example.com",
    displayName: "Manager",
    isSuperAdmin: false,
    tokenVersion: 0,
    disabledAt: null,
  };
}

function saSnap(overrides: Partial<AuthzSnapshot> = {}): AuthzSnapshot {
  return {
    user: saActor(),
    global: new Set<GlobalAction>(),
    membershipPermissions: new Map<string, Set<ParticularAction>>(),
    teamsForCatalog: new Map(),
    catalogIds: new Set(),
    ...overrides,
  };
}

function managerSnap(): AuthzSnapshot {
  return saSnap({
    user: managerActor(),
    membershipPermissions: new Map([
      ["TEM-A", new Set<ParticularAction>(["manage_permissions"])],
    ]),
  });
}

const defaultQuery = {
  sort: "created_at" as const,
  order: "asc" as const,
  limit: 50,
};

describe("identity users service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repository.listMembershipDetailsForUsers.mockResolvedValue([]);
    repository.listGlobalPermissionsForUsers.mockResolvedValue([]);
    repository.readSortValueFromUser.mockReturnValue(
      "2024-01-01T00:00:00.000Z",
    );
  });

  it("forbids users without admin scope from listing users", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue({
      ...saActor(),
      isSuperAdmin: false,
    });
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(
      saSnap({ user: { ...saActor(), isSuperAdmin: false } }),
    );
    await expect(
      listUsersService(new Request("http://localhost/api/users"), defaultQuery),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("lists users for super admin with globals", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(saActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(saSnap());
    const createdAt = new Date("2024-01-01T00:00:00.000Z");
    repository.listUsersAdmin.mockResolvedValue([
      {
        id: "USR-1",
        email: "a@example.com",
        password_hash: "x",
        display_name: "A",
        is_super_admin: false,
        token_version: 0,
        disabled_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      },
    ]);
    repository.listGlobalPermissionsForUsers.mockResolvedValue([
      { user_id: "USR-1", action: "approve_field_standards" },
    ]);

    const page = await listUsersService(
      new Request("http://localhost/api/users"),
      defaultQuery,
    );
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.global_permissions).toEqual([
      "approve_field_standards",
    ]);
    expect(page.next_cursor).toBeNull();
  });

  it("scopes manager list and strips out-of-scope memberships and globals", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(managerSnap());
    const createdAt = new Date("2024-01-01T00:00:00.000Z");
    repository.listUsersAdmin.mockResolvedValue([
      {
        id: "USR-1",
        email: "a@example.com",
        password_hash: "x",
        display_name: "A",
        is_super_admin: false,
        token_version: 0,
        disabled_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      },
    ]);
    repository.listMembershipDetailsForUsers.mockResolvedValue([
      {
        user_id: "USR-1",
        team_id: "TEM-A",
        team_name: "Alpha",
        title: null,
        action: "upload",
      },
      {
        user_id: "USR-1",
        team_id: "TEM-B",
        team_name: "Beta",
        title: null,
        action: "publish",
      },
    ]);

    const page = await listUsersService(
      new Request("http://localhost/api/users"),
      defaultQuery,
    );
    expect(repository.listUsersAdmin).toHaveBeenCalledWith(
      expect.objectContaining({ scopeTeamIds: ["TEM-A"] }),
    );
    expect(page.items[0]?.global_permissions).toEqual([]);
    expect(page.items[0]?.memberships).toEqual([
      {
        team_id: "TEM-A",
        team_name: "Alpha",
        title: null,
        permissions: ["upload"],
      },
    ]);
  });

  it("forbids managers from using global/super-admin list filters", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(managerSnap());
    await expect(
      listUsersService(new Request("http://localhost/api/users"), {
        ...defaultQuery,
        is_super_admin: true,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("returns a next_cursor when more rows exist and rejects bad cursors", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(saActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(saSnap());
    const createdAt = new Date("2024-01-01T00:00:00.000Z");
    repository.listUsersAdmin.mockResolvedValue([
      {
        id: "USR-1",
        email: "a@example.com",
        password_hash: "x",
        display_name: "A",
        is_super_admin: false,
        token_version: 0,
        disabled_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      },
      {
        id: "USR-2",
        email: "b@example.com",
        password_hash: "x",
        display_name: "B",
        is_super_admin: false,
        token_version: 0,
        disabled_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      },
    ]);
    repository.readSortValueFromUser.mockReturnValue(createdAt.toISOString());

    const page = await listUsersService(
      new Request("http://localhost/api/users"),
      { ...defaultQuery, limit: 1 },
    );
    expect(page.items).toHaveLength(1);
    expect(page.next_cursor).toBeTruthy();
    expect(decodeUsersListCursor(page.next_cursor ?? "", "created_at").id).toBe(
      "USR-1",
    );

    expect(() => decodeUsersListCursor("%%%", "created_at")).toThrow(
      ValidationError,
    );
    expect(() =>
      decodeUsersListCursor(
        encodeUsersListCursor({ sortValue: "not-a-date", id: "USR-1" }),
        "created_at",
      ),
    ).toThrow(ValidationError);
  });

  it("creates a user for a team manager only with in-scope team_id", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(managerActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(managerSnap());
    repository.findUserByEmail.mockResolvedValue(null);
    repository.findTeamById.mockResolvedValue({
      id: "TEM-A",
      name: "Alpha",
      created_at: new Date(),
      updated_at: new Date(),
    });
    const createdAt = new Date("2024-01-02T00:00:00.000Z");
    repository.insertUser.mockResolvedValue({
      id: "USR-new",
      email: "new@example.com",
      password_hash: "hashed",
      display_name: "New",
      is_super_admin: false,
      token_version: 0,
      disabled_at: null,
      created_at: createdAt,
      updated_at: createdAt,
    });

    await expect(
      createUser(new Request("http://localhost/api/users"), {
        email: "new@example.com",
        password: "password12",
        display_name: "New",
        is_super_admin: false,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      createUser(new Request("http://localhost/api/users"), {
        email: "new@example.com",
        password: "password12",
        display_name: "New",
        is_super_admin: true,
        team_id: "TEM-A",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const created = await createUser(
      new Request("http://localhost/api/users"),
      {
        email: "new@example.com",
        password: "password12",
        display_name: "New",
        is_super_admin: false,
        team_id: "TEM-A",
        particular_actions: ["upload"],
      },
    );
    expect(created.id).toBe("USR-new");
    expect(repository.upsertTeamMember).toHaveBeenCalledWith(
      expect.objectContaining({ teamId: "TEM-A", userId: "USR-new" }),
      expect.anything(),
    );
    expect(repository.upsertTeamMemberPermission).toHaveBeenCalledWith(
      expect.objectContaining({
        teamId: "TEM-A",
        userId: "USR-new",
        action: "upload",
        grantedBy: "USR-mgr",
      }),
      expect.anything(),
    );
  });

  it("blocks demoting the last active Super Admin", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(saActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(saSnap());
    repository.findUserById.mockResolvedValue({
      id: "USR-sa",
      email: "sa@example.com",
      password_hash: "x",
      display_name: "SA",
      is_super_admin: true,
      token_version: 0,
      disabled_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    });
    repository.lockAndCountActiveSuperAdmins.mockResolvedValue(1);

    await expect(
      patchUser(new Request("http://localhost/api/users/USR-sa"), "USR-sa", {
        is_super_admin: false,
      }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(repository.updateUser).not.toHaveBeenCalled();
  });

  it("demotes a Super Admin when another remains", async () => {
    vi.mocked(requireUserFromRequest).mockResolvedValue(saActor());
    vi.mocked(loadAuthzSnapshotForUser).mockResolvedValue(saSnap());
    const row = {
      id: "USR-sa",
      email: "sa@example.com",
      password_hash: "x",
      display_name: "SA",
      is_super_admin: false,
      token_version: 0,
      disabled_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    };
    repository.findUserById.mockResolvedValue({ ...row, is_super_admin: true });
    repository.lockAndCountActiveSuperAdmins.mockResolvedValue(2);
    repository.updateUser.mockResolvedValue(row);

    const result = await patchUser(
      new Request("http://localhost/api/users/USR-sa"),
      "USR-sa",
      { is_super_admin: false },
    );
    expect(result.is_super_admin).toBe(false);
    expect(repository.updateUser).toHaveBeenCalled();
  });
});
