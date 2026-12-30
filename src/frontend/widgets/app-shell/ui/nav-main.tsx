"use client";

import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { activeCatalogIdFromPath } from "../lib/active-catalog-id";
import type { AppNavChild, AppNavItem } from "../model/nav";
import { CatalogTablesNav } from "./catalog-tables-nav";
import { useCatalogs } from "@/entities/catalog";
import { canAccessUsersAdmin, canApproveRows, useMe } from "@/entities/session";
import { copy } from "@/shared/copy";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/shared/ui/collapsible";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/shared/ui/sidebar";

type NavMainProps = {
  items: AppNavItem[];
};

type NavItemProps = {
  item: AppNavItem;
};

// Placeholder items use aria-disabled, not disabled: disabled buttons get no pointer events, so their "coming soon" hint never shows.
const COMING_SOON_CLASS_NAME =
  "aria-disabled:pointer-events-auto aria-disabled:cursor-not-allowed";

function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function hasActiveNavChild(
  pathname: string,
  childItems: AppNavChild[],
): boolean {
  return childItems.some(
    (child) => child.href && isNavItemActive(pathname, child.href),
  );
}

function NavLinkItem({ item, href }: NavItemProps & { href: string }) {
  const pathname = usePathname();
  const Icon = item.icon;
  const isActive = isNavItemActive(pathname, href);

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={isActive} tooltip={item.label}>
        <Link href={href} aria-current={isActive ? "page" : undefined}>
          <Icon />
          <span>{item.label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function NavDisabledItem({ item }: NavItemProps) {
  const Icon = item.icon;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        aria-disabled
        className={COMING_SOON_CLASS_NAME}
        tooltip={`${item.label} · ${copy.shell.comingSoon}`}
      >
        <Icon />
        <span>{item.label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function NavChildItem({
  child,
  onNavigate,
}: {
  child: AppNavChild;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  if (child.href) {
    const isActive = isNavItemActive(pathname, child.href);
    return (
      <SidebarMenuSubItem>
        <SidebarMenuSubButton asChild isActive={isActive}>
          <Link
            href={child.href}
            aria-current={isActive ? "page" : undefined}
            onClick={onNavigate}
          >
            <span>{child.label}</span>
          </Link>
        </SidebarMenuSubButton>
      </SidebarMenuSubItem>
    );
  }

  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton asChild className={COMING_SOON_CLASS_NAME}>
        <button
          aria-disabled
          type="button"
          title={`${child.label} · ${copy.shell.comingSoon}`}
        >
          <span>{child.label}</span>
        </button>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  );
}

type NavGroupItemProps = NavItemProps & {
  childItems: AppNavChild[];
  /** The section has its own page: the name links to it and only the arrow toggles the list. */
  pageLink?: { href: string; toggleLabel: string };
  /** Rendered under the children, e.g. loading / empty / error states. */
  statusSlot?: ReactNode;
  onChildNavigate?: () => void;
};

function NavGroupItem({
  item,
  childItems,
  pageLink,
  statusSlot,
  onChildNavigate,
}: NavGroupItemProps) {
  const Icon = item.icon;
  const pathname = usePathname();
  const {
    isMobile,
    open: isSidebarOpen,
    setOpen: setSidebarOpen,
  } = useSidebar();
  const isRouteActive =
    (item.href ? isNavItemActive(pathname, item.href) : false) ||
    hasActiveNavChild(pathname, childItems);
  // Start open on the current section; the user can still collapse while staying on a child route.
  const [isExpandedByUser, setIsExpandedByUser] = useState(isRouteActive);
  // Highlight while browsing the section or while the current route is inside it.
  const isActive = isExpandedByUser || isRouteActive;

  function onPageLinkClick() {
    // A collapsed sidebar hides the sub-list, so going to the page opens both.
    if (!isMobile && !isSidebarOpen) {
      setSidebarOpen(true);
      setIsExpandedByUser(true);
    }
  }

  function onExpandedChange(nextIsExpanded: boolean) {
    // Collapsed sidebar hides sub-lists, so the first click expands the sidebar and opens the list.
    if (!isMobile && !isSidebarOpen) {
      setSidebarOpen(true);
      setIsExpandedByUser(true);
      return;
    }
    setIsExpandedByUser(nextIsExpanded);
  }

  return (
    <Collapsible
      asChild
      className="group/collapsible"
      onOpenChange={onExpandedChange}
      open={isExpandedByUser}
    >
      <SidebarMenuItem>
        {pageLink ? (
          <>
            <SidebarMenuButton asChild isActive={isActive} tooltip={item.label}>
              <Link
                href={pageLink.href}
                aria-current={pathname === pageLink.href ? "page" : undefined}
                onClick={onPageLinkClick}
              >
                <Icon />
                <span>{item.label}</span>
              </Link>
            </SidebarMenuButton>
            {/* w-6: the default 20px arrow is below the minimum target size (axe target-size). */}
            <CollapsibleTrigger asChild>
              <SidebarMenuAction
                aria-label={pageLink.toggleLabel}
                className="w-6 peer-data-[size=default]/menu-button:top-1"
              >
                <ChevronLeftIcon className="transition-transform group-data-[state=open]/collapsible:-rotate-90" />
              </SidebarMenuAction>
            </CollapsibleTrigger>
          </>
        ) : (
          <CollapsibleTrigger asChild>
            <SidebarMenuButton isActive={isActive} tooltip={item.label}>
              <Icon />
              <span>{item.label}</span>
              <ChevronLeftIcon className="ms-auto transition-transform group-data-[state=open]/collapsible:-rotate-90" />
            </SidebarMenuButton>
          </CollapsibleTrigger>
        )}
        <CollapsibleContent>
          <SidebarMenuSub>
            {childItems.map((child) => (
              <NavChildItem
                key={child.id}
                child={child}
                onNavigate={onChildNavigate}
              />
            ))}
            {statusSlot}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  );
}

function CatalogsNavStatus({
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
      <SidebarMenuSubItem role="status" aria-live="polite">
        <span className="text-sidebar-foreground/70 px-2 text-[13px]">
          {copy.shell.catalogsNav.loading}
        </span>
      </SidebarMenuSubItem>
    );
  }
  if (isError) {
    return (
      <SidebarMenuSubItem role="alert">
        <span className="text-sidebar-foreground/70 px-2 text-[13px]">
          {copy.shell.catalogsNav.error}
        </span>
        <SidebarMenuSubButton asChild>
          <button type="button" onClick={onRetry}>
            <span>{copy.shell.catalogsNav.retry}</span>
          </button>
        </SidebarMenuSubButton>
      </SidebarMenuSubItem>
    );
  }
  if (isEmpty) {
    return (
      <SidebarMenuSubItem>
        <span className="text-sidebar-foreground/70 px-2 text-[13px]">
          {copy.shell.catalogsNav.empty}
        </span>
      </SidebarMenuSubItem>
    );
  }
  return null;
}

type MainNavEntryProps = NavItemProps & {
  /** A catalog was picked in the list: show its tables again after "back". */
  onEnterCatalog: () => void;
};

function CatalogsNavEntry({ item, onEnterCatalog }: MainNavEntryProps) {
  const { data, isPending, isError, refetch } = useCatalogs();
  const childItems: AppNavChild[] = (data ?? []).map((catalog) => ({
    id: catalog.id,
    label: catalog.display_name,
    href: `/catalogs/${catalog.id}`,
  }));

  return (
    <NavGroupItem
      item={item}
      childItems={childItems}
      onChildNavigate={onEnterCatalog}
      pageLink={
        item.href
          ? { href: item.href, toggleLabel: copy.shell.catalogsNav.toggle }
          : undefined
      }
      statusSlot={
        <CatalogsNavStatus
          isPending={isPending}
          isError={isError}
          isEmpty={data?.length === 0}
          onRetry={() => void refetch()}
        />
      }
    />
  );
}

function AdminNavEntry({ item }: NavItemProps) {
  const { data: me, isPending } = useMe();
  const childItems = (item.children ?? []).filter((child) => {
    if (child.id !== "admin-users-and-permissions") {
      return true;
    }
    // Keep visible while /me loads so the nav does not flash empty for admins.
    return isPending || canAccessUsersAdmin(me);
  });
  return <NavGroupItem item={item} childItems={childItems} />;
}

/** Only a team lead sees the approvals page in the menu. */
function ApprovalsNavEntry({ item, href }: NavItemProps & { href: string }) {
  const { data: me } = useMe();
  return canApproveRows(me) ? <NavLinkItem item={item} href={href} /> : null;
}

function NavEntry({ item, onEnterCatalog }: MainNavEntryProps) {
  if (item.id === "catalogs") {
    return <CatalogsNavEntry item={item} onEnterCatalog={onEnterCatalog} />;
  }
  if (item.id === "admin") {
    return <AdminNavEntry item={item} />;
  }
  if (item.id === "approvals" && item.href) {
    return <ApprovalsNavEntry item={item} href={item.href} />;
  }
  if (item.children) {
    return <NavGroupItem item={item} childItems={item.children} />;
  }
  if (item.href) {
    return <NavLinkItem item={item} href={item.href} />;
  }
  return <NavDisabledItem item={item} />;
}

function MainNav({
  items,
  onEnterCatalog,
}: NavMainProps & { onEnterCatalog: () => void }) {
  return (
    <SidebarGroup>
      <nav aria-label={copy.shell.navigation}>
        <SidebarMenu>
          {items.map((item) => (
            <NavEntry
              key={item.id}
              item={item}
              onEnterCatalog={onEnterCatalog}
            />
          ))}
        </SidebarMenu>
      </nav>
    </SidebarGroup>
  );
}

/** Inside a catalog the sidebar drills down to its tables; elsewhere it is the main nav. */
export function NavMain({ items }: NavMainProps) {
  const pathCatalogId = activeCatalogIdFromPath(usePathname());
  // "Back" keeps the main nav for this catalog only, without changing the page.
  const [dismissedCatalogId, setDismissedCatalogId] = useState<string | null>(
    null,
  );
  // Leaving the catalog forgets the dismissal, so coming back drills down again.
  if (dismissedCatalogId !== null && dismissedCatalogId !== pathCatalogId) {
    setDismissedCatalogId(null);
  }

  if (pathCatalogId !== null && pathCatalogId !== dismissedCatalogId) {
    return (
      <CatalogTablesNav
        catalogId={pathCatalogId}
        onBack={() => setDismissedCatalogId(pathCatalogId)}
      />
    );
  }

  return (
    <MainNav items={items} onEnterCatalog={() => setDismissedCatalogId(null)} />
  );
}
