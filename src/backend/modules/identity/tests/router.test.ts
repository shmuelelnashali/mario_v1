import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  assertRateLimit: vi.fn(() =>
    Promise.resolve({
      isAllowed: true,
      remaining: 1,
      resetAt: Date.now() + 60_000,
      limit: 20,
    }),
  ),
  login: vi.fn(),
}));

vi.mock("@/core/http/rate-limit", () => ({
  assertRateLimit: mocks.assertRateLimit,
}));

vi.mock("@/core/config", () => ({
  loadConfig: () => ({
    trustedProxyHops: 1,
    authJwtSecret: "test-jwt-secret-at-least-32-chars!!",
    authRefreshTtlDays: 30,
  }),
  loadLogLevel: () => "silent" as const,
}));

vi.mock("../service", () => ({
  login: mocks.login,
  refreshSession: vi.fn(),
  logout: vi.fn(),
  getMe: vi.fn(),
  listUsers: vi.fn(),
  createUser: vi.fn(),
  getUser: vi.fn(),
  patchUser: vi.fn(),
  revokeUserSessions: vi.fn(),
  putGlobalPermission: vi.fn(),
  deleteGlobalPermission: vi.fn(),
  listTeams: vi.fn(),
  createTeam: vi.fn(),
  getTeam: vi.fn(),
  patchTeam: vi.fn(),
  deleteTeam: vi.fn(),
  putTeamMember: vi.fn(),
  deleteTeamMember: vi.fn(),
  listTeamMembers: vi.fn(),
  listTeamCatalogs: vi.fn(),
  putTeamCatalog: vi.fn(),
  deleteTeamCatalog: vi.fn(),
  putTeamMemberPermission: vi.fn(),
  deleteTeamMemberPermission: vi.fn(),
}));

import { RateLimitError } from "@/core/errors";
import { identityRouter } from "../router";

describe("identityRouter.login rate limits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.login.mockResolvedValue({
      accessToken: "access",
      refreshToken: "refresh",
      accessMaxAgeSeconds: 900,
      refreshMaxAgeSeconds: 86_400,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("throttles by trusted client IP and email, with memory redisFailure", async () => {
    const request = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "9.9.9.9, 203.0.113.10",
      },
      body: JSON.stringify({
        email: "Admin@Example.com",
        password: "password12",
      }),
    });

    const response = await identityRouter.login(request);
    expect(response.status).toBe(200);

    expect(mocks.assertRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "auth.login.ip",
        key: "ip:203.0.113.10",
        redisFailure: "memory",
      }),
    );
    expect(mocks.assertRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "auth.login.email",
        key: expect.stringMatching(/^email:/) as unknown as string,
        redisFailure: "memory",
      }),
    );
  });

  it("surfaces rate limit errors as 429 Problem Details", async () => {
    mocks.assertRateLimit.mockRejectedValueOnce(
      new RateLimitError({
        retryAfterSeconds: 30,
        limit: 20,
        remaining: 0,
      }),
    );

    const request = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.10",
      },
      body: JSON.stringify({
        email: "a@example.com",
        password: "password12",
      }),
    });

    const response = await identityRouter.login(request);
    expect(response.status).toBe(429);
    expect(response.headers.get("content-type")).toContain(
      "application/problem+json",
    );
  });
});
