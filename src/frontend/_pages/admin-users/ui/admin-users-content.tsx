"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";

import {
  replaceUsersSearchParam,
  usersListQueryFromSearchParams,
} from "../lib/users-list-search-params";
import { AdminUsersToolbar } from "./admin-users-toolbar";
import { UsersListPanel } from "./users-list-panel";
import { usersTableColumns } from "./users-table-columns";
import { useMe } from "@/entities/session";
import { useTeams } from "@/entities/team";
import { UsersApiError, useUsers, usersErrorMessage } from "@/entities/user";
import { CreateUserDialog, EditUserDialog } from "@/features/manage-users";
import { copy } from "@/shared/copy";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

const adminCopy = copy.adminUsers;

export function AdminUsersContent() {
  const { data: me } = useMe();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const isSuperAdmin = Boolean(me?.is_super_admin);
  const listQuery = usersListQueryFromSearchParams(searchParams);
  const deepLinkUserId = searchParams.get("user");
  const usersQuery = useUsers({ query: listQuery });
  const teamsQuery = useTeams();
  const columns = usersTableColumns(isSuperAdmin);
  const editingUser =
    usersQuery.data?.find((user) => user.id === deepLinkUserId) ?? null;
  const teams = teamsQuery.data ?? [];
  const isInitialSkeletonVisible =
    usersQuery.isPending && !usersQuery.isPlaceholderData;

  function replaceUsersUrl(next: URLSearchParams) {
    startTransition(() => {
      const query = next.toString();
      router.replace(query ? `/admin/users?${query}` : "/admin/users");
    });
  }

  function commitSearch(nextValue: string) {
    replaceUsersUrl(
      replaceUsersSearchParam(searchParams, "q", nextValue.trim() || null),
    );
  }

  function setUserDeepLink(userId: string | null) {
    replaceUsersUrl(replaceUsersSearchParam(searchParams, "user", userId));
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminUsersToolbar
        listQuery={listQuery}
        onCommitSearch={commitSearch}
        onCreate={() => setIsCreateOpen(true)}
        searchParams={searchParams}
        teams={teams}
      />

      {isInitialSkeletonVisible ? (
        <Skeleton className="min-h-96 w-full" />
      ) : usersQuery.error ? (
        <ErrorState
          description={usersErrorMessage(usersQuery.error)}
          onRetry={() => void usersQuery.refetch()}
          title={adminCopy.loadError}
          traceId={
            usersQuery.error instanceof UsersApiError
              ? usersQuery.error.traceId
              : undefined
          }
        />
      ) : (
        <UsersListPanel
          columns={columns}
          hasNextPage={Boolean(usersQuery.hasNextPage)}
          isFetchingNextPage={usersQuery.isFetchingNextPage}
          items={usersQuery.data ?? []}
          onLoadMore={() => void usersQuery.fetchNextPage()}
          onRowActivate={(row) => setUserDeepLink(row.id)}
          selectedRowId={deepLinkUserId}
        />
      )}

      <CreateUserDialog
        isSuperAdmin={isSuperAdmin}
        onOpenChange={setIsCreateOpen}
        open={isCreateOpen}
        teams={teams}
      />
      <EditUserDialog
        allowSensitive={isSuperAdmin}
        onOpenChange={(open) => {
          if (!open) {
            setUserDeepLink(null);
          }
        }}
        open={editingUser !== null}
        teams={teams}
        user={editingUser}
      />
    </div>
  );
}
