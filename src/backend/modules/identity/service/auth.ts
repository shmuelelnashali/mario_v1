import "server-only";

import { loadConfig } from "@/core/config";
import { createSystemId } from "@/core/ids";
import { withManageUow } from "@/core/db/uow";
import {
  createOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  issueAccessToken,
  verifyPassword,
} from "@/core/security";

import { requireUserFromRequest } from "./require-user";
import { loadAuthzSnapshotForUser } from "./authz";
import { evaluateRevokedRefreshReuse, normalizeEmail } from "./policy";
import {
  InvalidCredentialsError,
  RefreshReuseDetectedError,
  SessionExpiredError,
} from "../errors";
import * as repository from "../repository";
import type { LoginBody, MeResponse } from "../schemas";
import {
  accessMaxAgeSeconds,
  issueTokenPair,
  refreshMaxAgeSeconds,
  refreshTtlMs,
  type AuthTokens,
} from "./shared";

export type { AuthTokens };

/** Cached dummy hash so unknown emails still pay Argon2 verify cost. */
let dummyPasswordHashPromise: Promise<string> | null = null;

function dummyPasswordHash(): Promise<string> {
  dummyPasswordHashPromise ??= hashPassword(
    "mario-timing-dummy-password-not-a-user",
  );
  return dummyPasswordHashPromise;
}

export async function login(body: LoginBody): Promise<AuthTokens> {
  const email = normalizeEmail(body.email);
  const user = await repository.findUserByEmail(email);
  const passwordHash = user?.password_hash ?? (await dummyPasswordHash());
  const isPasswordValid = await verifyPassword(body.password, passwordHash);
  // Same error for unknown / wrong password / disabled — avoid account enumeration.
  if (!user || !isPasswordValid || user.disabled_at) {
    throw new InvalidCredentialsError();
  }
  return issueTokenPair(user);
}

export async function refreshSession(
  refreshToken: string,
): Promise<AuthTokens> {
  if (!refreshToken) {
    throw new SessionExpiredError();
  }
  const tokenHash = hashOpaqueToken(refreshToken);
  const { authJwtSecret } = loadConfig();

  return withManageUow(async (client) => {
    const session = await repository.findRefreshSessionByHash(
      tokenHash,
      client,
    );
    if (!session) {
      throw new SessionExpiredError();
    }

    if (session.revoked_at) {
      // True reuse: successor was already rotated/revoked. Concurrent loser:
      // successor still live → fail this attempt without wiping the winner.
      const successor = session.replaced_by_session_id
        ? await repository.findRefreshSessionById(
            session.replaced_by_session_id,
            client,
          )
        : null;
      const decision = evaluateRevokedRefreshReuse({
        hasSuccessorId: Boolean(session.replaced_by_session_id),
        successor: successor
          ? {
              revokedAt: successor.revoked_at,
              replacedBySessionId: successor.replaced_by_session_id,
            }
          : null,
      });
      if (decision === "reuse_detected") {
        await repository.revokeRefreshFamily(session.family_id, client);
        throw new RefreshReuseDetectedError();
      }
      throw new SessionExpiredError();
    }

    if (session.expires_at.getTime() <= Date.now()) {
      await repository.revokeRefreshSession(session.id, client);
      throw new SessionExpiredError();
    }

    const user = await repository.findUserById(session.user_id, client);
    if (!user || user.disabled_at) {
      await repository.revokeRefreshFamily(session.family_id, client);
      throw new SessionExpiredError();
    }

    const newRefreshToken = createOpaqueToken();
    const newSessionId = createSystemId("RSS");
    await repository.insertRefreshSession(
      {
        id: newSessionId,
        userId: user.id,
        tokenHash: hashOpaqueToken(newRefreshToken),
        familyId: session.family_id,
        expiresAt: new Date(Date.now() + refreshTtlMs()),
      },
      client,
    );
    await repository.markRefreshReplaced(
      { sessionId: session.id, replacedBySessionId: newSessionId },
      client,
    );

    const accessToken = await issueAccessToken(
      { sub: user.id, tokenVersion: user.token_version },
      authJwtSecret,
      accessMaxAgeSeconds(),
    );

    return {
      accessToken,
      refreshToken: newRefreshToken,
      accessMaxAgeSeconds: accessMaxAgeSeconds(),
      refreshMaxAgeSeconds: refreshMaxAgeSeconds(),
    };
  });
}

export async function logout(
  request: Request,
  refreshToken: string | undefined,
): Promise<void> {
  try {
    await requireUserFromRequest(request);
  } catch {
    // Best-effort; logout still clears cookies at the HTTP layer.
  }
  if (!refreshToken) {
    return;
  }
  const tokenHash = hashOpaqueToken(refreshToken);
  await withManageUow(async (client) => {
    const session = await repository.findRefreshSessionByHash(
      tokenHash,
      client,
    );
    if (session && !session.revoked_at) {
      await repository.revokeRefreshSession(session.id, client);
    }
  });
}

export async function getMe(request: Request): Promise<MeResponse> {
  const user = await requireUserFromRequest(request);
  const snap = await loadAuthzSnapshotForUser(user);
  const memberships = await repository.listMembershipsForUser(user.id);

  return {
    id: user.id,
    email: user.email,
    display_name: user.displayName,
    is_super_admin: user.isSuperAdmin,
    global_permissions: [...snap.global],
    memberships: memberships.map((membership) => ({
      team_id: membership.team_id,
      title: membership.title,
      permissions: [
        ...(snap.membershipPermissions.get(membership.team_id) ?? []),
      ],
    })),
  };
}
