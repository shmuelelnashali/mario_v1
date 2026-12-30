import "server-only";

import {
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from "@/core/errors";

import type { AuthzDecision, GlobalAction } from "./policy";
import type { UserRow } from "../repository";
import type { UserListItem, UserMembership } from "../schemas";

export function throwAuthzDecision(decision: AuthzDecision): void {
  if (decision === "unauthorized") {
    throw new UnauthorizedError("Account disabled");
  }
  if (decision === "forbidden") {
    throw new ForbiddenError();
  }
}

export function encodeUsersListCursor(input: {
  sortValue: string;
  id: string;
}): string {
  return Buffer.from(JSON.stringify(input), "utf8").toString("base64url");
}

function parseCursorPayload(raw: string): { sortValue: string; id: string } {
  const parsed: unknown = JSON.parse(
    Buffer.from(raw, "base64url").toString("utf8"),
  );
  if (typeof parsed !== "object" || parsed === null) {
    throw new ValidationError("Invalid cursor");
  }
  const sortValue = (parsed as { sortValue?: unknown }).sortValue;
  const id = (parsed as { id?: unknown }).id;
  if (typeof sortValue !== "string" || typeof id !== "string") {
    throw new ValidationError("Invalid cursor");
  }
  if (sortValue.length === 0 || id.length === 0) {
    throw new ValidationError("Invalid cursor");
  }
  return { sortValue, id };
}

function assertCursorMatchesSort(
  sortValue: string,
  sort: "created_at" | "email" | "display_name",
): void {
  if (sort !== "created_at") {
    return;
  }
  if (Number.isNaN(Date.parse(sortValue))) {
    throw new ValidationError("Invalid cursor");
  }
}

export function decodeUsersListCursor(
  raw: string,
  sort: "created_at" | "email" | "display_name",
): {
  sortValue: string;
  id: string;
} {
  try {
    const cursor = parseCursorPayload(raw);
    assertCursorMatchesSort(cursor.sortValue, sort);
    return cursor;
  } catch (error) {
    if (error instanceof ValidationError) {
      throw error;
    }
    throw new ValidationError("Invalid cursor");
  }
}

export function buildUserListItem(input: {
  row: UserRow;
  globalPermissions: readonly GlobalAction[];
  memberships: readonly UserMembership[];
}): UserListItem {
  return {
    id: input.row.id,
    email: input.row.email,
    display_name: input.row.display_name,
    is_super_admin: input.row.is_super_admin,
    disabled_at: input.row.disabled_at
      ? input.row.disabled_at.toISOString()
      : null,
    created_at: input.row.created_at.toISOString(),
    global_permissions: [...input.globalPermissions],
    memberships: [...input.memberships],
  };
}
