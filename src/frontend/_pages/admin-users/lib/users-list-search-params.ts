import type { UsersListQuery } from "@/entities/user";

function optionalTrimmed(value: string | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function optionalSort(
  value: string | null,
): UsersListQuery["sort"] | undefined {
  if (value === "email" || value === "display_name" || value === "created_at") {
    return value;
  }
  return undefined;
}

function optionalOrder(
  value: string | null,
): UsersListQuery["order"] | undefined {
  if (value === "asc" || value === "desc") {
    return value;
  }
  return undefined;
}

function optionalBooleanFlag(value: string | null): boolean | undefined {
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  return undefined;
}

function multiOrUndefined(values: string[]): readonly string[] | undefined {
  return values.length > 0 ? values : undefined;
}

export function usersListQueryFromSearchParams(
  params: URLSearchParams,
): UsersListQuery {
  return {
    q: optionalTrimmed(params.get("q")),
    sort: optionalSort(params.get("sort")),
    order: optionalOrder(params.get("order")),
    team_id: multiOrUndefined(params.getAll("team_id").filter(Boolean)),
    particular_action: multiOrUndefined(
      params.getAll("particular_action").filter(Boolean),
    ),
    global_action: multiOrUndefined(
      params.getAll("global_action").filter(Boolean),
    ),
    is_super_admin: optionalBooleanFlag(params.get("is_super_admin")),
    disabled: optionalBooleanFlag(params.get("disabled")),
  };
}

export function replaceUsersSearchParam(
  params: URLSearchParams,
  key: string,
  value: string | null,
): URLSearchParams {
  const next = new URLSearchParams(params.toString());
  if (value === null || value.trim() === "") {
    next.delete(key);
  } else {
    next.set(key, value);
  }
  return next;
}

function replaceUsersSearchMultiParam(
  params: URLSearchParams,
  key: string,
  values: readonly string[],
): URLSearchParams {
  const next = new URLSearchParams(params.toString());
  next.delete(key);
  for (const value of values) {
    if (value.trim() !== "") {
      next.append(key, value);
    }
  }
  return next;
}

export function toggleUsersSearchMultiParam(
  params: URLSearchParams,
  key: string,
  value: string,
): URLSearchParams {
  const current = params.getAll(key);
  const nextValues = current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
  return replaceUsersSearchMultiParam(params, key, nextValues);
}
