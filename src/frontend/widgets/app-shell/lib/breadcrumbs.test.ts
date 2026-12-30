import { describe, expect, it } from "vitest";

import { resolveBreadcrumbs } from "./breadcrumbs";
import { copy } from "@/shared/copy";

describe("resolveBreadcrumbs", () => {
  it("has no breadcrumb outside the catalogs section", () => {
    expect(resolveBreadcrumbs("/")).toEqual([]);
    expect(resolveBreadcrumbs("/docs/api")).toEqual([]);
  });

  it("shows only the section for the catalogs root", () => {
    expect(resolveBreadcrumbs("/catalogs")).toEqual([
      { kind: "static", label: copy.shell.nav.catalogs, href: "/catalogs" },
    ]);
  });

  it("adds the catalog for the default details tab", () => {
    expect(resolveBreadcrumbs("/catalogs/CAT-1")).toEqual([
      { kind: "static", label: copy.shell.nav.catalogs, href: "/catalogs" },
      { kind: "catalog", catalogId: "CAT-1", href: "/catalogs/CAT-1" },
    ]);
  });

  it("adds the active tab after the catalog", () => {
    expect(resolveBreadcrumbs("/catalogs/CAT-1/tables")).toEqual([
      { kind: "static", label: copy.shell.nav.catalogs, href: "/catalogs" },
      { kind: "catalog", catalogId: "CAT-1", href: "/catalogs/CAT-1" },
      {
        kind: "static",
        label: copy.catalogs.tabs.tables,
        href: "/catalogs/CAT-1/tables",
      },
    ]);
  });

  it("shows the admin section (without a page) before the field library", () => {
    expect(resolveBreadcrumbs("/admin/field-library")).toEqual([
      { kind: "static", label: copy.shell.nav.admin },
      {
        kind: "static",
        label: copy.shell.nav.adminFieldLibrary,
        href: "/admin/field-library",
      },
    ]);
  });

  it("shows users admin breadcrumbs including the teams tab", () => {
    expect(resolveBreadcrumbs("/admin/users")).toEqual([
      { kind: "static", label: copy.shell.nav.admin },
      {
        kind: "static",
        label: copy.shell.nav.adminUsersAndPermissions,
        href: "/admin/users",
      },
    ]);
    expect(resolveBreadcrumbs("/admin/users/teams")).toEqual([
      { kind: "static", label: copy.shell.nav.admin },
      {
        kind: "static",
        label: copy.shell.nav.adminUsersAndPermissions,
        href: "/admin/users",
      },
      {
        kind: "static",
        label: copy.adminUsers.tabs.teams,
        href: "/admin/users/teams",
      },
    ]);
  });

  it("has no breadcrumb for other admin pages", () => {
    expect(resolveBreadcrumbs("/admin")).toEqual([]);
  });

  it("ignores an unknown tab segment", () => {
    expect(resolveBreadcrumbs("/catalogs/CAT-1/unknown")).toHaveLength(2);
  });
});
