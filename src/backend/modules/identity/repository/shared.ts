import "server-only";

import type { ManageDb } from "@/core/db/manage";
import { getManageDb } from "@/core/db/manage";
import type { ManageTx } from "@/core/db/uow";

export type ManageClient = ManageDb | ManageTx;

export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  display_name: string;
  is_super_admin: boolean;
  token_version: number;
  disabled_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type RefreshSessionRow = {
  id: string;
  user_id: string;
  token_hash: string;
  family_id: string;
  expires_at: Date;
  revoked_at: Date | null;
  replaced_by_session_id: string | null;
  created_at: Date;
  last_used_at: Date | null;
};

export type TeamRow = {
  id: string;
  name: string;
  created_at: Date;
  updated_at: Date;
};

export type MembershipRow = {
  team_id: string;
  user_id: string;
  title: string | null;
};

export function db(client?: ManageClient): ManageClient {
  return client ?? getManageDb();
}

export function mapUser(row: {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  isSuperAdmin: boolean;
  tokenVersion: number;
  disabledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): UserRow {
  return {
    id: row.id,
    email: row.email,
    password_hash: row.passwordHash,
    display_name: row.displayName,
    is_super_admin: row.isSuperAdmin,
    token_version: row.tokenVersion,
    disabled_at: row.disabledAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapSession(row: {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedBySessionId: string | null;
  createdAt: Date;
  lastUsedAt: Date | null;
}): RefreshSessionRow {
  return {
    id: row.id,
    user_id: row.userId,
    token_hash: row.tokenHash,
    family_id: row.familyId,
    expires_at: row.expiresAt,
    revoked_at: row.revokedAt,
    replaced_by_session_id: row.replacedBySessionId,
    created_at: row.createdAt,
    last_used_at: row.lastUsedAt,
  };
}

export function mapTeam(row: {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}): TeamRow {
  return {
    id: row.id,
    name: row.name,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapMembership(row: {
  teamId: string;
  userId: string;
  title: string | null;
}): MembershipRow {
  return {
    team_id: row.teamId,
    user_id: row.userId,
    title: row.title,
  };
}
