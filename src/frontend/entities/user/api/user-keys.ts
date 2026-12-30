/** Prefix of every users-admin query; mutations invalidate by it. */
export const allUsersQueryKey = ["users"] as const;

export type UsersListQuery = {
  q?: string;
  team_id?: readonly string[];
  particular_action?: readonly string[];
  global_action?: readonly string[];
  is_super_admin?: boolean;
  disabled?: boolean;
  sort?: "created_at" | "email" | "display_name";
  order?: "asc" | "desc";
  limit?: number;
};

export function usersListQueryKey(query: UsersListQuery = {}) {
  return ["users", "list", query] as const;
}
