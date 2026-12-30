"use client";

import type { UsersListQuery } from "@/entities/user";
import type { Team } from "@/entities/team";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

import { UsersFiltersBar } from "./users-filters-bar";
import { UsersSearchBox } from "./users-search-box";

const adminCopy = copy.adminUsers;

type AdminUsersToolbarProps = {
  listQuery: UsersListQuery;
  searchParams: URLSearchParams;
  teams: readonly Team[];
  onCommitSearch: (value: string) => void;
  onCreate: () => void;
};

export function AdminUsersToolbar({
  listQuery,
  searchParams,
  teams,
  onCommitSearch,
  onCreate,
}: AdminUsersToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <UsersSearchBox
        key={listQuery.q ?? ""}
        initialValue={listQuery.q ?? ""}
        onCommit={onCommitSearch}
      />
      <UsersFiltersBar
        listQuery={listQuery}
        searchParams={searchParams}
        teams={teams}
      />
      <Button className="ms-auto" onClick={onCreate} type="button">
        {adminCopy.addUser}
      </Button>
    </div>
  );
}
