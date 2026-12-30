import { configureApiClient } from "@/shared/api/client";
import {
  usersCreate,
  usersDeleteGlobalPermission,
  usersList,
  usersPatch,
  usersPutGlobalPermission,
  type CreateUserBody,
  type GlobalAction,
  type PatchUserBody,
  type UserListItem,
  type UserListResponse,
  type UsersListData,
} from "@/shared/api/generated";
import {
  zOkResponse,
  zUserListItem,
  zUserListResponse,
} from "@/shared/api/generated/zod.gen";

import { toUsersApiErrorFromResult } from "./users-api-error";
import type { UsersListQuery } from "./user-keys";

export type {
  CreateUserBody,
  GlobalAction,
  PatchUserBody,
  UserListItem,
  UserListResponse,
};

type SdkResult<T> = {
  data?: T;
  error?: unknown;
  response: Response;
};

function unwrap<T>(result: SdkResult<T>, parse: (data: unknown) => T): T {
  if (result.error || result.data === undefined) {
    throw toUsersApiErrorFromResult({
      error: result.error,
      response: result.response,
    });
  }
  return parse(result.data);
}

function toUsersListQuery(
  query: UsersListQuery & { cursor?: string },
): UsersListData["query"] {
  return {
    q: query.q,
    team_id: query.team_id ? [...query.team_id] : undefined,
    particular_action: query.particular_action
      ? ([...query.particular_action] as NonNullable<
          UsersListData["query"]
        >["particular_action"])
      : undefined,
    global_action: query.global_action
      ? ([...query.global_action] as NonNullable<
          UsersListData["query"]
        >["global_action"])
      : undefined,
    is_super_admin:
      query.is_super_admin === undefined
        ? undefined
        : query.is_super_admin
          ? "true"
          : "false",
    disabled:
      query.disabled === undefined
        ? undefined
        : query.disabled
          ? "true"
          : "false",
    sort: query.sort,
    order: query.order,
    limit: query.limit,
    cursor: query.cursor,
  };
}

export async function fetchUsers(
  query: UsersListQuery & { cursor?: string } = {},
): Promise<UserListResponse> {
  configureApiClient();
  const result = await usersList({ query: toUsersListQuery(query) });
  return unwrap(result, (data) => zUserListResponse.parse(data));
}

export async function createUser(body: CreateUserBody): Promise<UserListItem> {
  configureApiClient();
  const result = await usersCreate({ body });
  return unwrap(result, (data) => zUserListItem.parse(data));
}

export async function patchUser(input: {
  userId: string;
  body: PatchUserBody;
}): Promise<UserListItem> {
  configureApiClient();
  const result = await usersPatch({
    path: { userId: input.userId },
    body: input.body,
  });
  return unwrap(result, (data) => zUserListItem.parse(data));
}

export async function putUserGlobalPermission(input: {
  userId: string;
  action: GlobalAction;
}): Promise<void> {
  configureApiClient();
  const result = await usersPutGlobalPermission({
    path: { userId: input.userId },
    body: { action: input.action },
  });
  unwrap(result, (data) => zOkResponse.parse(data));
}

export async function deleteUserGlobalPermission(input: {
  userId: string;
  action: GlobalAction;
}): Promise<void> {
  configureApiClient();
  const result = await usersDeleteGlobalPermission({
    path: { userId: input.userId, action: input.action },
  });
  unwrap(result, (data) => zOkResponse.parse(data));
}
