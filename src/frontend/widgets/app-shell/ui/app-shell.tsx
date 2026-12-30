"use client";

import type { ReactNode } from "react";

import { AppBreadcrumb } from "./app-breadcrumb";
import { AppSidebar } from "./app-sidebar";
import { UserMenu } from "./user-menu";
import type { AppShellUser } from "../model/user";
import { copy } from "@/shared/copy";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/shared/ui/sidebar";

type AppShellProps = {
  children: ReactNode;
  defaultOpen?: boolean;
  user: AppShellUser;
};

export function AppShell({
  children,
  defaultOpen = true,
  user,
}: AppShellProps) {
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <AppSidebar />
      {/* The inset variant keeps the sidebar geometry; its card look (margin, radius, shadow) is dropped so only a thin divider remains.
          min-w-0: wide page content (tables) scrolls inside itself instead of widening the page. */}
      <SidebarInset className="min-w-0 md:border-s md:peer-data-[variant=inset]:m-0 md:peer-data-[variant=inset]:rounded-none md:peer-data-[variant=inset]:shadow-none md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ms-0">
        <header className="flex h-12 shrink-0 items-center gap-2 px-4">
          {/* Desktop toggles from inside the sidebar; mobile needs an outside opener. */}
          <SidebarTrigger
            aria-label={copy.shell.toggleSidebar}
            className="md:hidden"
          />
          <AppBreadcrumb />
          <div className="ms-auto">
            <UserMenu user={user} />
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
