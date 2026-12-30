"use client";

import Link from "next/link";

import { NavMain } from "./nav-main";
import { appNavItems } from "../model/nav";
import { copy } from "@/shared/copy";
import { BrandLogo } from "@/shared/ui/brand-logo";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarRail,
  SidebarTrigger,
} from "@/shared/ui/sidebar";

export function AppSidebar() {
  return (
    <Sidebar
      side="right"
      variant="inset"
      dir="rtl"
      collapsible="icon"
      className="ps-0"
    >
      <SidebarHeader>
        {/* Fixed h-12 and start-aligned in both states: SidebarMenuButton lg shrinks when collapsed, and centering would shift the logo sideways. */}
        <Link
          href="/"
          className="hover:bg-sidebar-accent ring-sidebar-ring flex h-12 items-center gap-2 rounded-md outline-hidden focus-visible:ring-2"
        >
          {/* max-w-none: the header padding flips instantly on expand, and Tailwind's img max-width:100% would squash the logo for one frame. */}
          <BrandLogo className="size-8 max-w-none shrink-0" size={32} />
          <span className="truncate text-base font-semibold group-data-[collapsible=icon]:hidden">
            {copy.appName}
          </span>
        </Link>
        {/* Match nav icons when collapsed; stay end-aligned under the brand when expanded. */}
        <SidebarTrigger className="size-8! self-end group-data-[collapsible=icon]:self-start" />
      </SidebarHeader>

      <SidebarContent>
        <NavMain items={appNavItems} />
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
