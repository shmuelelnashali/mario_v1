import type { LucideIcon } from "lucide-react";
import {
  CheckSquareIcon,
  DatabaseIcon,
  FilesIcon,
  HomeIcon,
  SettingsIcon,
  UploadIcon,
} from "lucide-react";

import { copy } from "@/shared/copy";

export type AppNavChild = {
  id: string;
  label: string;
  /** Without an href the child is a "coming soon" placeholder. */
  href?: string;
};

export type AppNavItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** The item's page. With `children` it marks the section root (auto-expand); catalogs also link to it. */
  href?: string;
  /** Present (even if empty) = the item expands into a nested list. */
  children?: AppNavChild[];
};

export const appNavItems: AppNavItem[] = [
  {
    id: "home",
    label: copy.shell.nav.home,
    href: "/",
    icon: HomeIcon,
  },
  {
    id: "upload",
    label: copy.shell.nav.upload,
    icon: UploadIcon,
  },
  {
    id: "files",
    label: copy.shell.nav.files,
    href: "/datasets",
    icon: FilesIcon,
  },
  {
    id: "catalogs",
    label: copy.shell.nav.catalogs,
    href: "/catalogs",
    icon: DatabaseIcon,
    children: [],
  },
  {
    id: "approvals",
    label: copy.shell.nav.approvals,
    href: "/approvals",
    icon: CheckSquareIcon,
  },
  {
    id: "admin",
    label: copy.shell.nav.admin,
    href: "/admin",
    icon: SettingsIcon,
    children: [
      {
        id: "admin-reports-and-bi",
        label: copy.shell.nav.adminReportsAndBi,
      },
      {
        id: "admin-field-library",
        label: copy.shell.nav.adminFieldLibrary,
        href: "/admin/field-library",
      },
      {
        id: "admin-rules",
        label: copy.shell.nav.adminRules,
        href: "/admin/rules",
      },
      {
        id: "admin-users-and-permissions",
        label: copy.shell.nav.adminUsersAndPermissions,
        href: "/admin/users",
      },
    ],
  },
];
