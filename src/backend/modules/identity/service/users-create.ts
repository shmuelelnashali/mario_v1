import "server-only";

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { withManageUow } from "@/core/db/uow";
import { hashPassword } from "@/core/security";

import {
  evaluateCreateUserAuthorization,
  GRANTABLE_PARTICULAR_ACTIONS,
  normalizeEmail,
  type ParticularAction,
} from "./policy";
import * as repository from "../repository";
import type { CreateUserBody, UserListItem } from "../schemas";
import { isUniqueViolation } from "./shared";
import { hydrateAfterWrite, loadActorAdminScope } from "./users-list";

function assertCreateUserAuthz(
  authz: ReturnType<typeof evaluateCreateUserAuthorization>,
): {
  mode: "super_admin" | "team_manager";
  teamId: string | null;
} {
  if (authz.decision === "unauthorized") {
    throw new UnauthorizedError("Account disabled");
  }
  if (authz.decision === "invalid") {
    throw new ValidationError("team_id is required");
  }
  if (authz.decision !== "ok") {
    throw new ForbiddenError();
  }
  return { mode: authz.mode, teamId: authz.teamId };
}

function assertGrantableActions(
  actions: readonly ParticularAction[],
  teamId: string | null,
): void {
  for (const action of actions) {
    if (!GRANTABLE_PARTICULAR_ACTIONS.has(action)) {
      throw new ValidationError("Action is not grantable");
    }
  }
  if (actions.length > 0 && teamId === null) {
    throw new ValidationError("particular_actions require team_id");
  }
}

async function insertUserWithOptionalMembership(input: {
  actorId: string;
  email: string;
  passwordHash: string;
  displayName: string;
  isSuperAdmin: boolean;
  teamId: string | null;
  title: string | null | undefined;
  actions: readonly ParticularAction[];
}): Promise<repository.UserRow> {
  return withManageUow(async (client) => {
    const row = await repository.insertUser(
      {
        id: createSystemId("USR"),
        email: input.email,
        passwordHash: input.passwordHash,
        displayName: input.displayName,
        isSuperAdmin: input.isSuperAdmin,
      },
      client,
    );
    if (!input.teamId) {
      return row;
    }
    const team = await repository.findTeamById(input.teamId, client);
    if (!team) {
      throw new NotFoundError("Team not found");
    }
    await repository.upsertTeamMember(
      {
        teamId: input.teamId,
        userId: row.id,
        title: input.title,
      },
      client,
    );
    for (const action of input.actions) {
      await repository.upsertTeamMemberPermission(
        {
          teamId: input.teamId,
          userId: row.id,
          action,
          grantedBy: input.actorId,
        },
        client,
      );
    }
    return row;
  });
}

export async function createUser(
  request: Request,
  body: CreateUserBody,
): Promise<UserListItem> {
  const { actor, scope } = await loadActorAdminScope(request);
  const authz = assertCreateUserAuthz(
    evaluateCreateUserAuthorization({
      actor,
      scope,
      teamId: body.team_id,
      isSuperAdminRequested: body.is_super_admin ?? false,
    }),
  );
  const actions = body.particular_actions ?? [];
  assertGrantableActions(actions, authz.teamId);

  const email = normalizeEmail(body.email);
  const existing = await repository.findUserByEmail(email);
  if (existing) {
    throw new ConflictError("Email already registered");
  }

  try {
    const created = await insertUserWithOptionalMembership({
      actorId: actor.id,
      email,
      passwordHash: await hashPassword(body.password),
      displayName: body.display_name,
      isSuperAdmin:
        authz.mode === "super_admin" ? (body.is_super_admin ?? false) : false,
      teamId: authz.teamId,
      title: body.title,
      actions,
    });
    return hydrateAfterWrite(created, actor, scope);
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ValidationError) {
      throw error;
    }
    if (isUniqueViolation(error)) {
      throw new ConflictError("Email already registered");
    }
    throw error;
  }
}
