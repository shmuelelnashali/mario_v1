"use client";

import { ChevronDownIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  replaceUsersSearchParam,
  toggleUsersSearchMultiParam,
} from "../lib/users-list-search-params";
import type { UsersListQuery } from "@/entities/user";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";

const adminCopy = copy.adminUsers;
const PARTICULAR_ACTIONS = Object.keys(
  adminCopy.particularActions,
) as (keyof typeof adminCopy.particularActions)[];

const ALL_TEAMS = "__all__";

type TeamOption = { id: string; name: string };

type UsersFiltersBarProps = {
  searchParams: URLSearchParams;
  listQuery: UsersListQuery;
  teams: readonly TeamOption[];
};

function statusValue(disabled: boolean | undefined): string {
  if (disabled === undefined) {
    return "all";
  }
  return disabled ? "disabled" : "active";
}

export function UsersFiltersBar({
  searchParams,
  listQuery,
  teams,
}: UsersFiltersBarProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [isParticularOpen, setIsParticularOpen] = useState(false);

  function replace(next: URLSearchParams) {
    startTransition(() => {
      router.replace(`/admin/users?${next.toString()}`);
    });
  }

  function setParam(key: string, value: string | null) {
    replace(replaceUsersSearchParam(searchParams, key, value));
  }

  const selectedParticular = new Set(listQuery.particular_action ?? []);
  const selectedTeam = listQuery.team_id?.[0] ?? ALL_TEAMS;
  const particularCount = selectedParticular.size;

  return (
    <div
      aria-label={adminCopy.filtersLabel}
      className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
    >
      <Select
        onValueChange={(value) => {
          setParam(
            "disabled",
            value === "all" ? null : value === "disabled" ? "true" : "false",
          );
        }}
        value={statusValue(listQuery.disabled)}
      >
        <SelectTrigger aria-label={adminCopy.filterStatus} className="w-auto">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="all">{adminCopy.filterStatusAll}</SelectItem>
          <SelectItem value="active">{adminCopy.filterStatusActive}</SelectItem>
          <SelectItem value="disabled">
            {adminCopy.filterStatusDisabled}
          </SelectItem>
        </SelectContent>
      </Select>

      <Select
        onValueChange={(value) => {
          const next = replaceUsersSearchParam(searchParams, "team_id", null);
          if (value !== ALL_TEAMS) {
            next.append("team_id", value);
          }
          replace(next);
        }}
        value={selectedTeam}
      >
        <SelectTrigger aria-label={adminCopy.filterTeam} className="w-auto">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value={ALL_TEAMS}>{adminCopy.filterTeamAll}</SelectItem>
          {teams.map((team) => (
            <SelectItem key={team.id} value={team.id}>
              {team.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        onValueChange={(value) => setParam("sort", value || "created_at")}
        value={listQuery.sort ?? "created_at"}
      >
        <SelectTrigger aria-label={adminCopy.filterSort} className="w-auto">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="created_at">
            {adminCopy.filterSortCreated}
          </SelectItem>
          <SelectItem value="email">{adminCopy.filterSortEmail}</SelectItem>
          <SelectItem value="display_name">
            {adminCopy.filterSortName}
          </SelectItem>
        </SelectContent>
      </Select>

      <DropdownMenu open={isParticularOpen} onOpenChange={setIsParticularOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={adminCopy.filterParticular}
            className="gap-1"
            type="button"
            variant="outline"
          >
            <span className="inline-flex items-center gap-1">
              <span>{adminCopy.filterParticular}</span>
              <span
                aria-hidden={particularCount === 0}
                className="inline-block w-7 text-start tabular-nums"
              >
                {particularCount > 0 ? `(${particularCount})` : null}
              </span>
            </span>
            <ChevronDownIcon className="opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-48">
          {PARTICULAR_ACTIONS.map((action) => {
            const isChecked = selectedParticular.has(action);
            return (
              <DropdownMenuItem
                key={action}
                className="gap-2"
                onSelect={(event) => {
                  event.preventDefault();
                  replace(
                    toggleUsersSearchMultiParam(
                      searchParams,
                      "particular_action",
                      action,
                    ),
                  );
                }}
              >
                <Checkbox
                  aria-hidden
                  checked={isChecked}
                  className="pointer-events-none"
                  tabIndex={-1}
                />
                <span>{adminCopy.particularActions[action]}</span>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <Button
        onClick={() => replace(new URLSearchParams())}
        type="button"
        variant="outline"
      >
        {adminCopy.clearFilters}
      </Button>
    </div>
  );
}
