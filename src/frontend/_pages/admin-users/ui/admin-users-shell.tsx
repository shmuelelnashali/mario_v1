"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { canAccessUsersAdmin, useMe } from "@/entities/session";
import { copy } from "@/shared/copy";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";

const adminCopy = copy.adminUsers;

type AdminUsersShellProps = {
  children: ReactNode;
};

function activeTabFromPath(pathname: string): "users" | "teams" {
  return pathname.includes("/teams") ? "teams" : "users";
}

export function AdminUsersShell({ children }: AdminUsersShellProps) {
  const pathname = usePathname();
  const { data: me, isPending, isError, refetch } = useMe();
  const activeTab = activeTabFromPath(pathname);

  if (isPending) {
    return (
      <div className="w-full px-6 py-6">
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="w-full px-6 py-6">
        <ErrorState
          onRetry={() => void refetch()}
          title={adminCopy.sessionLoadError}
        />
      </div>
    );
  }

  if (!canAccessUsersAdmin(me)) {
    return (
      <div className="w-full px-6 py-6">
        <EmptyState
          description={adminCopy.forbiddenDescription}
          title={adminCopy.forbiddenTitle}
        />
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col">
      <div className="border-b px-6 pt-6">
        <Tabs value={activeTab} className="gap-0">
          <TabsList variant="line" aria-label={adminCopy.tabsLabel}>
            <TabsTrigger asChild value="users">
              <Link href="/admin/users">{adminCopy.tabs.users}</Link>
            </TabsTrigger>
            <TabsTrigger asChild value="teams">
              <Link href="/admin/users/teams">{adminCopy.tabs.teams}</Link>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <Tabs value={activeTab} className="gap-0">
        <TabsContent value={activeTab} className="w-full px-6 py-6 text-base">
          {children}
        </TabsContent>
      </Tabs>
    </div>
  );
}
