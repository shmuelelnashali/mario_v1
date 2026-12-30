import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

import { jsonBody, jsonContent, problems } from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerAuthPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  registry.registerPath({
    method: "post",
    path: "/api/auth/login",
    operationId: "authLogin",
    tags: ["auth"],
    summary: "Log in with email and password",
    description:
      "Authenticates with email/password and sets HttpOnly access + refresh cookies. JWT access token carries only subject and token_version.",
    security: [],
    request: {
      body: jsonBody(schemas.LoginBody),
    },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Authenticated; cookies set"),
      ...problems(schemas.ProblemDetails, {
        "401": "Invalid credentials or disabled account",
        "422": "Validation failed",
        "429": "Rate limit exceeded",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/auth/refresh",
    operationId: "authRefresh",
    tags: ["auth"],
    summary: "Rotate refresh token",
    description:
      "Atomically rotates the refresh cookie. Concurrent refresh of the same token succeeds for only one caller; reuse of a rotated token revokes the family.",
    security: [{ refreshCookieAuth: [] }],
    responses: {
      "200": jsonContent(schemas.OkResponse, "New cookie pair issued"),
      ...problems(schemas.ProblemDetails, {
        "401": "Missing, expired, or reused refresh token",
        "429": "Rate limit exceeded",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/auth/logout",
    operationId: "authLogout",
    tags: ["auth"],
    summary: "Log out current session",
    description:
      "Revokes the current refresh session when present and clears auth cookies.",
    // Matches runtime: clears cookies even when no valid session remains.
    security: [],
    responses: {
      "200": jsonContent(schemas.OkResponse, "Cookies cleared"),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/auth/me",
    operationId: "authMe",
    tags: ["auth"],
    summary: "Current user profile",
    description:
      "Returns identity, global permissions, and membership permission summary for UI.",
    responses: {
      "200": jsonContent(schemas.MeResponse, "Current user"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
      }),
    },
  });
}
