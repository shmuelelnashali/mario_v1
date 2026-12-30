import { copy } from "@/shared/copy";

export type Crumb =
  /** Without an `href` the crumb is a plain label (a section with no page). */
  | { kind: "static"; label: string; href?: string }
  /** The label is the catalog's name, loaded by the component. */
  | { kind: "catalog"; catalogId: string; href: string };

const CATALOG_TAB_LABELS: Readonly<Record<string, string>> = {
  tables: copy.catalogs.tabs.tables,
  fields: copy.catalogs.tabs.fields,
  views: copy.catalogs.tabs.views,
};

function catalogsCrumbs(catalogId?: string, tab?: string): Crumb[] {
  const crumbs: Crumb[] = [
    { kind: "static", label: copy.shell.nav.catalogs, href: "/catalogs" },
  ];
  if (!catalogId) {
    return crumbs;
  }

  crumbs.push({ kind: "catalog", catalogId, href: `/catalogs/${catalogId}` });
  const tabLabel = tab ? CATALOG_TAB_LABELS[tab] : undefined;
  if (tab && tabLabel) {
    crumbs.push({
      kind: "static",
      label: tabLabel,
      href: `/catalogs/${catalogId}/${tab}`,
    });
  }
  return crumbs;
}

/**
 * The hierarchy of the current page, from the section root to the page itself.
 * The last crumb is the current location (rendered without a link).
 * Pages outside the catalogs and admin sections have no breadcrumb.
 */
export function resolveBreadcrumbs(pathname: string): Crumb[] {
  const [section, second, third] = pathname.split("/").filter(Boolean);
  if (section === "catalogs") {
    return catalogsCrumbs(second, third);
  }
  if (section === "admin" && second === "field-library") {
    return [
      { kind: "static", label: copy.shell.nav.admin },
      {
        kind: "static",
        label: copy.shell.nav.adminFieldLibrary,
        href: "/admin/field-library",
      },
    ];
  }
  if (section === "admin" && second === "users") {
    const crumbs: Crumb[] = [
      { kind: "static", label: copy.shell.nav.admin },
      {
        kind: "static",
        label: copy.shell.nav.adminUsersAndPermissions,
        href: "/admin/users",
      },
    ];
    if (third === "teams") {
      crumbs.push({
        kind: "static",
        label: copy.adminUsers.tabs.teams,
        href: "/admin/users/teams",
      });
    }
    return crumbs;
  }
  return [];
}
