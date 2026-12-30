import "server-only";

import { NotFoundError } from "@/core/errors";
import { jsonResponse, routeHandler } from "@/core/http/handler";
import { assertRateLimit } from "@/core/http/rate-limit";
import { parseJsonBody, parseWithSchema } from "@/core/http/validate";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  authCookieOptions,
  readCookie,
  serializeAuthCookie,
  serializeClearAuthCookie,
} from "@/core/security";

import { isGlobalAction, isParticularAction } from "./service/policy";
import {
  clientIpRateLimitKey,
  emailRateLimitKey,
} from "./service/rate-limit-key";
import {
  createTeamBodySchema,
  createUserBodySchema,
  globalPermissionBodySchema,
  listUsersQuerySchema,
  loginBodySchema,
  patchTeamBodySchema,
  patchUserBodySchema,
  putTeamMemberBodySchema,
  teamMemberPermissionBodySchema,
} from "./schemas";
import type { AuthTokens } from "./service";
import * as service from "./service";

function optionalAll(
  params: URLSearchParams,
  key: string,
): string[] | undefined {
  const values = params.getAll(key);
  return values.length > 0 ? values : undefined;
}

function parseListUsersQuery(request: Request) {
  const params = new URL(request.url).searchParams;
  return parseWithSchema(listUsersQuerySchema, {
    q: params.get("q") ?? undefined,
    team_id: optionalAll(params, "team_id"),
    particular_action: optionalAll(params, "particular_action"),
    global_action: optionalAll(params, "global_action"),
    is_super_admin: params.get("is_super_admin") ?? undefined,
    disabled: params.get("disabled") ?? undefined,
    sort: params.get("sort") ?? undefined,
    order: params.get("order") ?? undefined,
    limit: params.get("limit") ?? undefined,
    cursor: params.get("cursor") ?? undefined,
  });
}

/** Auth paths keep limiting via memory when Redis is down — never fail open. */
const AUTH_RATE_LIMIT = {
  redisFailure: "memory" as const,
};

function withAuthCookies(data: unknown, tokens: AuthTokens): Response {
  const response = jsonResponse(data);
  const headers = new Headers(response.headers);
  headers.append(
    "set-cookie",
    serializeAuthCookie(ACCESS_COOKIE, tokens.accessToken, {
      ...authCookieOptions(tokens.accessMaxAgeSeconds),
    }),
  );
  headers.append(
    "set-cookie",
    serializeAuthCookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...authCookieOptions(tokens.refreshMaxAgeSeconds),
    }),
  );
  return new Response(response.body, {
    status: response.status,
    headers,
  });
}

function clearAuthCookies(data: unknown = { ok: true }): Response {
  const response = jsonResponse(data);
  const headers = new Headers(response.headers);
  headers.append("set-cookie", serializeClearAuthCookie(ACCESS_COOKIE));
  headers.append("set-cookie", serializeClearAuthCookie(REFRESH_COOKIE));
  return new Response(response.body, {
    status: response.status,
    headers,
  });
}

function refreshFromRequest(request: Request): string | undefined {
  return readCookie(request.headers.get("cookie"), REFRESH_COOKIE);
}

export const identityRouter = {
  login(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      await assertRateLimit({
        bucket: "auth.login.ip",
        key: clientIpRateLimitKey(request),
        limit: 20,
        windowMs: 60_000,
        ...AUTH_RATE_LIMIT,
      });
      // Email bucket after parse: rotating spoofed XFF cannot reset it.
      const body = await parseJsonBody(request, loginBodySchema);
      await assertRateLimit({
        bucket: "auth.login.email",
        key: emailRateLimitKey(body.email),
        limit: 10,
        windowMs: 60_000,
        ...AUTH_RATE_LIMIT,
      });
      const tokens = await service.login(body);
      return withAuthCookies({ ok: true }, tokens);
    });
  },

  refresh(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      await assertRateLimit({
        bucket: "auth.refresh.ip",
        key: clientIpRateLimitKey(request),
        limit: 60,
        windowMs: 60_000,
        ...AUTH_RATE_LIMIT,
      });
      const refreshToken = refreshFromRequest(request) ?? "";
      const tokens = await service.refreshSession(refreshToken);
      return withAuthCookies({ ok: true }, tokens);
    });
  },

  logout(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      await service.logout(request, refreshFromRequest(request));
      return clearAuthCookies({ ok: true });
    });
  },

  me(request: Request): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getMe(request)),
    );
  },

  listUsers(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      const query = parseListUsersQuery(request);
      return jsonResponse(await service.listUsers(request, query));
    });
  },

  createUser(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createUserBodySchema);
      const user = await service.createUser(request, body);
      return jsonResponse(user, { status: 201 });
    });
  },

  getUser(request: Request, userId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getUser(request, userId)),
    );
  },

  patchUser(request: Request, userId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchUserBodySchema);
      return jsonResponse(await service.patchUser(request, userId, body));
    });
  },

  revokeUserSessions(request: Request, userId: string): Promise<Response> {
    return routeHandler(request, async () => {
      await service.revokeUserSessions(request, userId);
      return jsonResponse({ ok: true });
    });
  },

  putGlobalPermission(request: Request, userId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, globalPermissionBodySchema);
      await service.putGlobalPermission(request, userId, body.action);
      return jsonResponse({ ok: true });
    });
  },

  deleteGlobalPermission(
    request: Request,
    userId: string,
    action: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      if (!isGlobalAction(action)) {
        throw new NotFoundError("Permission not found");
      }
      await service.deleteGlobalPermission(request, userId, action);
      return jsonResponse({ ok: true });
    });
  },

  listTeams(request: Request): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({ items: await service.listTeams(request) }),
    );
  },

  createTeam(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createTeamBodySchema);
      const team = await service.createTeam(request, body);
      return jsonResponse(team, { status: 201 });
    });
  },

  getTeam(request: Request, teamId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getTeam(request, teamId)),
    );
  },

  patchTeam(request: Request, teamId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchTeamBodySchema);
      return jsonResponse(await service.patchTeam(request, teamId, body));
    });
  },

  deleteTeam(request: Request, teamId: string): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteTeam(request, teamId);
      return jsonResponse({ ok: true });
    });
  },

  listTeamMembers(request: Request, teamId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({ items: await service.listTeamMembers(request, teamId) }),
    );
  },

  listTeamCatalogs(request: Request, teamId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({ items: await service.listTeamCatalogs(request, teamId) }),
    );
  },

  putTeamMember(
    request: Request,
    teamId: string,
    userId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, putTeamMemberBodySchema);
      await service.putTeamMember(request, {
        teamId,
        userId,
        title: body.title,
      });
      return jsonResponse({ ok: true });
    });
  },

  deleteTeamMember(
    request: Request,
    teamId: string,
    userId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteTeamMember(request, teamId, userId);
      return jsonResponse({ ok: true });
    });
  },

  putTeamCatalog(
    request: Request,
    teamId: string,
    catalogId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      await service.putTeamCatalog(request, teamId, catalogId);
      return jsonResponse({ ok: true });
    });
  },

  deleteTeamCatalog(
    request: Request,
    teamId: string,
    catalogId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteTeamCatalog(request, teamId, catalogId);
      return jsonResponse({ ok: true });
    });
  },

  putTeamMemberPermission(
    request: Request,
    teamId: string,
    userId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, teamMemberPermissionBodySchema);
      await service.putTeamMemberPermission(request, {
        teamId,
        targetUserId: userId,
        action: body.action,
      });
      return jsonResponse({ ok: true });
    });
  },

  deleteTeamMemberPermission(
    request: Request,
    input: { teamId: string; userId: string; action: string },
  ): Promise<Response> {
    return routeHandler(request, async () => {
      if (!isParticularAction(input.action)) {
        throw new NotFoundError("Permission not found");
      }
      await service.deleteTeamMemberPermission(request, {
        teamId: input.teamId,
        targetUserId: input.userId,
        action: input.action,
      });
      return jsonResponse({ ok: true });
    });
  },
};
