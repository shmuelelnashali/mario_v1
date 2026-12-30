import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import { jsonBody, jsonContent, problems } from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerTeamsPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const teamIdParams = z.object({ teamId: z.string() });
  const teamUserParams = z.object({
    teamId: z.string(),
    userId: z.string(),
  });
  const teamCatalogParams = z.object({
    teamId: z.string(),
    catalogId: z.string(),
  });
  const teamUserActionParams = z.object({
    teamId: z.string(),
    userId: z.string(),
    action: schemas.ParticularAction,
  });

  registry.registerPath({
    method: "get",
    path: "/api/teams",
    operationId: "teamsList",
    tags: ["teams"],
    summary: "List teams in admin scope",
    description:
      "Super Admin sees all teams. A team permission manager sees only teams where they have manage_permissions. Other authenticated users receive an empty list.",
    responses: {
      "200": jsonContent(schemas.TeamListResponse, "Team list"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/teams",
    operationId: "teamsCreate",
    tags: ["teams"],
    summary: "Create team",
    description: "Super Admin only.",
    request: {
      body: jsonBody(schemas.CreateTeamBody),
    },
    responses: {
      "201": jsonContent(schemas.Team, "Team created"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "409": "Name conflict",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/teams/{teamId}",
    operationId: "teamsGet",
    tags: ["teams"],
    summary: "Get team",
    description:
      "Super Admin, or a permission manager for that team. Outside scope returns 404.",
    request: { params: teamIdParams },
    responses: {
      "200": jsonContent(schemas.Team, "Team"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/teams/{teamId}",
    operationId: "teamsPatch",
    tags: ["teams"],
    summary: "Rename team",
    description: "Super Admin only.",
    request: {
      params: teamIdParams,
      body: jsonBody(schemas.PatchTeamBody),
    },
    responses: {
      "200": jsonContent(schemas.Team, "Updated team"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Name conflict",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/teams/{teamId}",
    operationId: "teamsDelete",
    tags: ["teams"],
    summary: "Delete team",
    description: "Super Admin only. Cascades memberships and permissions.",
    request: { params: teamIdParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Deleted"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/teams/{teamId}/members",
    operationId: "teamsListMembers",
    tags: ["teams"],
    summary: "List team members",
    description:
      "Super Admin or a permission manager for the team. Returns membership titles and particular permissions.",
    request: { params: teamIdParams },
    responses: {
      "200": jsonContent(schemas.TeamMemberListResponse, "Members"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/teams/{teamId}/catalogs",
    operationId: "teamsListCatalogs",
    tags: ["teams"],
    summary: "List catalogs linked to a team",
    description:
      "Super Admin, team member, or permission manager for the team.",
    request: { params: teamIdParams },
    responses: {
      "200": jsonContent(schemas.TeamCatalogListResponse, "Catalogs"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "put",
    path: "/api/teams/{teamId}/members/{userId}",
    operationId: "teamsPutMember",
    tags: ["teams"],
    summary: "Add or update team member",
    description:
      "Super Admin, or a permission manager for the same team. Title is optional metadata, not an ACL.",
    request: {
      params: teamUserParams,
      body: jsonBody(schemas.PutTeamMemberBody),
    },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Membership upserted"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Team or user not found",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/teams/{teamId}/members/{userId}",
    operationId: "teamsDeleteMember",
    tags: ["teams"],
    summary: "Remove team member",
    description:
      "Super Admin, or a permission manager for the same team. Cascades particular permissions for the membership.",
    request: { params: teamUserParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Removed"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "put",
    path: "/api/teams/{teamId}/catalogs/{catalogId}",
    operationId: "teamsPutCatalog",
    tags: ["teams"],
    summary: "Link catalog to team",
    description: "Super Admin only in MVP.",
    request: { params: teamCatalogParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Linked"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Team not found",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/teams/{teamId}/catalogs/{catalogId}",
    operationId: "teamsDeleteCatalog",
    tags: ["teams"],
    summary: "Unlink catalog from team",
    description: "Super Admin only in MVP.",
    request: { params: teamCatalogParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Unlinked"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "put",
    path: "/api/teams/{teamId}/members/{userId}/permissions",
    operationId: "teamsPutMemberPermission",
    tags: ["teams"],
    summary: "Grant particular permission on membership",
    description:
      "Requires manage_permissions on the same team, or Super Admin. A team permission manager may grant any particular action in that team, including manage_permissions and grants to themselves.",
    request: {
      params: teamUserParams,
      body: jsonBody(schemas.TeamMemberPermissionBody),
    },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Granted"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/teams/{teamId}/members/{userId}/permissions/{action}",
    operationId: "teamsDeleteMemberPermission",
    tags: ["teams"],
    summary: "Revoke particular permission on membership",
    description:
      "Requires manage_permissions on the same team, or Super Admin.",
    request: { params: teamUserActionParams },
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
