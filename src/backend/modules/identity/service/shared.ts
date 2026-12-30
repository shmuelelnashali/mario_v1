import "server-only";

import { isUniqueViolation } from "@/core/db/pg-errors";
import { ForbiddenError } from "@/core/errors";
import { loadConfig } from "@/core/config";
import { createSystemId } from "@/core/ids";
import {
  createOpaqueToken,
  hashOpaqueToken,
  issueAccessToken,
} from "@/core/security";

import { requireUserFromRequest } from "./require-user";
import type { TeamRow } from "../repository";
import * as repository from "../repository";
import type { TeamDto } from "../schemas";

export { isUniqueViolation };

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  accessMaxAgeSeconds: number;
  refreshMaxAgeSeconds: number;
};

/** Access token and cookie lifetime (AUTH_ACCESS_TTL_MINUTES, default 15). */
export function accessMaxAgeSeconds(): number {
  return loadConfig().authAccessTtlMinutes * 60;
}

export function refreshTtlMs(): number {
  return loadConfig().authRefreshTtlDays * 24 * 60 * 60 * 1000;
}

export function refreshMaxAgeSeconds(): number {
  return loadConfig().authRefreshTtlDays * 24 * 60 * 60;
}

export function toTeamDto(row: TeamRow): TeamDto {
  return {
    id: row.id,
    name: row.name,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function requireSuperAdmin(request: Request) {
  const user = await requireUserFromRequest(request);
  if (!user.isSuperAdmin) {
    throw new ForbiddenError("Super Admin required");
  }
  return user;
}

export async function issueTokenPair(user: {
  id: string;
  token_version: number;
}): Promise<AuthTokens> {
  const { authJwtSecret } = loadConfig();
  const accessToken = await issueAccessToken(
    { sub: user.id, tokenVersion: user.token_version },
    authJwtSecret,
    accessMaxAgeSeconds(),
  );
  const refreshToken = createOpaqueToken();
  const sessionId = createSystemId("RSS");
  const familyId = createSystemId("RSF");
  await repository.insertRefreshSession({
    id: sessionId,
    userId: user.id,
    tokenHash: hashOpaqueToken(refreshToken),
    familyId,
    expiresAt: new Date(Date.now() + refreshTtlMs()),
  });
  return {
    accessToken,
    refreshToken,
    accessMaxAgeSeconds: accessMaxAgeSeconds(),
    refreshMaxAgeSeconds: refreshMaxAgeSeconds(),
  };
}
