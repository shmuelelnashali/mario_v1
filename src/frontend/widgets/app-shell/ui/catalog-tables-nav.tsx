"use client";

import { ChevronRightIcon } from "lucide-react";

import { useCatalog, useCatalogTables } from "@/entities/catalog";
import { copy } from "@/shared/copy";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/shared/ui/sidebar";

type CatalogTablesNavProps = {
  catalogId: string;
  /** Restores the main sidebar without leaving the current page. */
  onBack: () => void;
};

function TablesStatus({
  isPending,
  isError,
  isEmpty,
  onRetry,
}: {
  isPending: boolean;
  isError: boolean;
  isEmpty: boolean;
  onRetry: () => void;
}) {
  if (isPending) {
    return (
      <SidebarMenuItem role="status" aria-live="polite">
        <span className="text-sidebar-foreground/70 px-2 text-[13px]">
          {copy.shell.catalogTablesNav.loading}
        </span>
      </SidebarMenuItem>
    );
  }
  if (isError) {
    return (
      <SidebarMenuItem role="alert">
        <span className="text-sidebar-foreground/70 px-2 text-[13px]">
          {copy.shell.catalogTablesNav.error}
        </span>
        <SidebarMenuButton asChild>
          <button type="button" onClick={onRetry}>
            <span>{copy.shell.catalogTablesNav.retry}</span>
          </button>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }
  if (isEmpty) {
    return (
      <SidebarMenuItem>
        <span className="text-sidebar-foreground/70 px-2 text-[13px]">
          {copy.shell.catalogTablesNav.empty}
        </span>
      </SidebarMenuItem>
    );
  }
  return null;
}

export function CatalogTablesNav({ catalogId, onBack }: CatalogTablesNavProps) {
  const { data: catalog } = useCatalog(catalogId);
  const {
    data: tables,
    isPending,
    isError,
    refetch,
  } = useCatalogTables(catalogId);

  return (
    <SidebarGroup>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            onClick={onBack}
            tooltip={copy.shell.catalogTablesNav.back}
          >
            <ChevronRightIcon />
            <span>{copy.shell.catalogTablesNav.back}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
      {catalog ? (
        <SidebarGroupLabel>{catalog.display_name}</SidebarGroupLabel>
      ) : null}
      <nav
        aria-label={copy.catalogs.tabs.tables}
        className="group-data-[collapsible=icon]:hidden"
      >
        <SidebarMenu>
          {(tables ?? []).map((table) => (
            <SidebarMenuItem key={table.id}>
              {/* A table has no page of its own yet; the list is drill-down context only. */}
              <SidebarMenuButton
                aria-disabled
                className="aria-disabled:pointer-events-none"
              >
                <span>{table.display_name}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
          <TablesStatus
            isPending={isPending}
            isError={isError}
            isEmpty={tables?.length === 0}
            onRetry={() => void refetch()}
          />
        </SidebarMenu>
      </nav>
    </SidebarGroup>
  );
}
