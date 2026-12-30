import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import { listUsersQuerySchema } from "@/modules/identity/schemas";

import { jsonBody, jsonContent, problems } from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerUsersPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const userIdParams = z.object({ userId: z.string() });
  const userActionParams = z.object({
    userId: z.string(),
    action: schemas.GlobalAction,
  });

  registry.registerPath({
    method: "get",
    path: "/api/users",
    operationId: "usersList",
    tags: ["users"],
    summary: "List users in admin scope",
    description:
      "Super Admin sees all users. A team permission manager sees only members of teams where they have manage_permissions. Supports free-text search, filters, sort, and keyset cursor pagination.",
    request: {
      query: listUsersQuerySchema,
    },
    responses: {
      "200": jsonContent(schemas.UserListResponse, "User list page"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/users",
    operationId: "usersCreate",
    tags: ["users"],
    summary: "Create user",
    description:
      "Super Admin may create any user. A team permission manager must supply team_id in their managed scope and cannot set is_super_admin. Optional particular_actions require team_id. No public self-registration.",
    request: {
      body: jsonBody(schemas.CreateUserBody),
    },
    responses: {
      "201": jsonContent(schemas.UserListItem, "User created"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Team not found",
        "409": "Email already exists",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/users/{userId}",
    operationId: "usersGet",
    tags: ["users"],
    summary: "Get user",
    description:
      "Super Admin, the user themselves, or a team permission manager for a user in their managed teams. Memberships returned to managers are scoped.",
    request: { params: userIdParams },
    responses: {
      "200": jsonContent(schemas.UserListItem, "User"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/users/{userId}",
    operationId: "usersPatch",
    tags: ["users"],
    summary: "Update user",
    description:
      "Self may update display_name. Team permission managers may update display_name for users in scope. Disable, password reset, and is_super_admin require Super Admin. Password change or disable also revokes all refresh sessions.",
    request: {
      params: userIdParams,
      body: jsonBody(schemas.PatchUserBody),
    },
    responses: {
      "200": jsonContent(schemas.UserListItem, "Updated user"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Would remove the last active Super Admin",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/users/{userId}/revoke-sessions",
    operationId: "usersRevokeSessions",
    tags: ["users"],
    summary: "Revoke all sessions",
    description:
      "Bumps token_version and revokes refresh sessions. Self or Super Admin.",
    request: { params: userIdParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Sessions revoked"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "put",
    path: "/api/users/{userId}/global-permissions",
    operationId: "usersPutGlobalPermission",
    tags: ["users"],
    summary: "Grant global permission",
    description: "Super Admin only.",
    request: {
      params: userIdParams,
      body: jsonBody(schemas.GlobalPermissionBody),
    },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Granted"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "User not found",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/users/{userId}/global-permissions/{action}",
    operationId: "usersDeleteGlobalPermission",
    tags: ["users"],
    summary: "Revoke global permission",
    description: "Super Admin only.",
    request: { params: userActionParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Revoked"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });
}
