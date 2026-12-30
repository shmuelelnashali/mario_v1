import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  findUserByEmail: vi.fn(),
  findRefreshSessionByHash: vi.fn(),
  findRefreshSessionById: vi.fn(),
  findUserById: vi.fn(),
  insertRefreshSession: vi.fn(),
  markRefreshReplaced: vi.fn(),
  revokeRefreshFamily: vi.fn(),
  revokeRefreshSession: vi.fn(),
  listMembershipsForUser: vi.fn(),
  listGlobalPermissions: vi.fn(),
  listParticularPermissionsForUser: vi.fn(),
  listTeamCatalogsForUser: vi.fn(),
}));

vi.mock("../../repository", () => repository);

vi.mock("@/core/db/uow", () => ({
  withManageUow: async <T>(fn: (client: object) => Promise<T>) => fn({}),
}));

vi.mock("@/core/config", () => ({
  loadConfig: () => ({
    authJwtSecret: "test-jwt-secret-at-least-32-chars!!",
    authAccessTtlMinutes: 15,
    authRefreshTtlDays: 30,
  }),
}));

vi.mock("../../service/require-user", () => ({
  requireUserFromRequest: vi.fn(),
}));

import { hashPassword } from "@/core/security";
import { requireUserFromRequest } from "../../service/require-user";
import {
  InvalidCredentialsError,
  RefreshReuseDetectedError,
  SessionExpiredError,
} from "../../errors";
import { login, logout, refreshSession } from "../../service/auth";

describe("identity auth service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects unknown emails with the same error as bad passwords", async () => {
    repository.findUserByEmail.mockResolvedValue(null);
    await expect(
      login({ email: "nobody@example.com", password: "password12" }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it("rejects disabled users without enumerating", async () => {
    const passwordHash = await hashPassword("password12");
    repository.findUserByEmail.mockResolvedValue({
      id: "USR-1",
      email: "a@example.com",
      password_hash: passwordHash,
      display_name: "A",
      is_super_admin: false,
      token_version: 0,
      disabled_at: new Date(),
      created_at: new Date(),
      updated_at: new Date(),
    });
    await expect(
      login({ email: "a@example.com", password: "password12" }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(repository.insertRefreshSession).not.toHaveBeenCalled();
  });

  it("issues tokens for a valid login", async () => {
    const passwordHash = await hashPassword("password12");
    repository.findUserByEmail.mockResolvedValue({
      id: "USR-1",
      email: "a@example.com",
      password_hash: passwordHash,
      display_name: "A",
      is_super_admin: true,
      token_version: 2,
      disabled_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    });
    repository.insertRefreshSession.mockResolvedValue(undefined);

    const tokens = await login({
      email: "a@example.com",
      password: "password12",
    });
    expect(tokens.accessToken.length).toBeGreaterThan(20);
    expect(tokens.refreshToken.length).toBeGreaterThan(20);
    expect(repository.insertRefreshSession).toHaveBeenCalledOnce();
  });

  it("detects refresh reuse and revokes the family", async () => {
    repository.findRefreshSessionByHash.mockResolvedValue({
      id: "RSS-old",
      user_id: "USR-1",
      token_hash: "x",
      family_id: "RSF-1",
      expires_at: new Date(Date.now() + 60_000),
      revoked_at: new Date(),
      replaced_by_session_id: "RSS-next",
      created_at: new Date(),
      last_used_at: null,
    });
    repository.findRefreshSessionById.mockResolvedValue({
      id: "RSS-next",
      user_id: "USR-1",
      token_hash: "y",
      family_id: "RSF-1",
      expires_at: new Date(Date.now() + 60_000),
      revoked_at: new Date(),
      replaced_by_session_id: null,
      created_at: new Date(),
      last_used_at: null,
    });

    await expect(refreshSession("opaque-token-value")).rejects.toBeInstanceOf(
      RefreshReuseDetectedError,
    );
    expect(repository.revokeRefreshFamily).toHaveBeenCalledWith("RSF-1", {});
  });

  it("treats concurrent refresh loser as session expired without family wipe", async () => {
    repository.findRefreshSessionByHash.mockResolvedValue({
      id: "RSS-old",
      user_id: "USR-1",
      token_hash: "x",
      family_id: "RSF-1",
      expires_at: new Date(Date.now() + 60_000),
      revoked_at: new Date(),
      replaced_by_session_id: "RSS-next",
      created_at: new Date(),
      last_used_at: null,
    });
    repository.findRefreshSessionById.mockResolvedValue({
      id: "RSS-next",
      user_id: "USR-1",
      token_hash: "y",
      family_id: "RSF-1",
      expires_at: new Date(Date.now() + 60_000),
      revoked_at: null,
      replaced_by_session_id: null,
      created_at: new Date(),
      last_used_at: null,
    });

    await expect(refreshSession("opaque-token-value")).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
    expect(repository.revokeRefreshFamily).not.toHaveBeenCalled();
  });

  it("logout revokes an active refresh session when present", async () => {
    vi.mocked(requireUserFromRequest).mockRejectedValue(new Error("no auth"));
    repository.findRefreshSessionByHash.mockResolvedValue({
      id: "RSS-1",
      user_id: "USR-1",
      token_hash: "x",
      family_id: "RSF-1",
      expires_at: new Date(Date.now() + 60_000),
      revoked_at: null,
      replaced_by_session_id: null,
      created_at: new Date(),
      last_used_at: null,
    });

    await logout(new Request("http://localhost/api/auth/logout"), "refresh");
    expect(repository.revokeRefreshSession).toHaveBeenCalledWith("RSS-1", {});
  });
});
