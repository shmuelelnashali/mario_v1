import "server-only";

import { cookies } from "next/headers";

import { loadConfig } from "@/core/config";
import { UnauthorizedError } from "@/core/errors";
import { bindRequestUser } from "@/core/observability/context";
import { ACCESS_COOKIE, verifyAccessToken } from "@/core/security";

import { findUserById } from "../repository";
import type { AuthenticatedUser } from "./policy";
import { isUserDisabled } from "./policy";

function toAuthenticatedUser(row: {
  id: string;
  email: string;
  display_name: string;
  is_super_admin: boolean;
  token_version: number;
  disabled_at: Date | null;
}): AuthenticatedUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    isSuperAdmin: row.is_super_admin,
    tokenVersion: row.token_version,
    disabledAt: row.disabled_at ? row.disabled_at.toISOString() : null,
  };
}

async function requireUserFromAccessToken(
  accessToken: string,
): Promise<AuthenticatedUser> {
  const { authJwtSecret } = loadConfig();
  let claims;
  try {
    claims = await verifyAccessToken(accessToken, authJwtSecret);
  } catch {
    throw new UnauthorizedError("Invalid or expired access token");
  }

  const row = await findUserById(claims.sub);
  if (!row) {
    throw new UnauthorizedError("User not found");
  }

  const user = toAuthenticatedUser(row);
  if (isUserDisabled(user)) {
    throw new UnauthorizedError("Account disabled");
  }
  if (user.tokenVersion !== claims.tokenVersion) {
    throw new UnauthorizedError("Session revoked");
  }

  bindRequestUser(user.id);
  return user;
}

/** Authenticated user from the access cookie (Next cookies() / RSC / Actions). */
export async function requireUser(): Promise<AuthenticatedUser> {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  if (!token) {
    throw new UnauthorizedError("Authentication required");
  }
  return requireUserFromAccessToken(token);
}

export async function requireUserFromRequest(
  request: Request,
): Promise<AuthenticatedUser> {
  const { readCookie } = await import("@/core/security");
  const token = readCookie(request.headers.get("cookie"), ACCESS_COOKIE);
  if (!token) {
    throw new UnauthorizedError("Authentication required");
  }
  return requireUserFromAccessToken(token);
}
