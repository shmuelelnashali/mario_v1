export function teamsListQueryKey() {
  return ["teams", "list"] as const;
}

export function teamMembersQueryKey(teamId: string) {
  return ["teams", "members", teamId] as const;
}

export function teamCatalogsQueryKey(teamId: string) {
  return ["teams", "catalogs", teamId] as const;
}
