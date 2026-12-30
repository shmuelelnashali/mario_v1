"use client";

import { ChevronDownIcon } from "lucide-react";

import type { AppShellUser } from "../model/user";
import { LogoutMenuItem } from "@/features/auth";
import { ThemeToggleMenuItem } from "@/features/theme-toggle";
import { copy } from "@/shared/copy";
import { Avatar, AvatarFallback } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

type UserMenuProps = {
  user: AppShellUser;
};

function userInitial(displayName: string): string {
  const trimmed = displayName.trim();
  if (!trimmed) {
    return copy.shell.userInitial;
  }
  return trimmed.charAt(0).toLocaleUpperCase("he");
}

function UserAvatar({
  displayName,
  isDecorative = false,
}: {
  displayName: string;
  isDecorative?: boolean;
}) {
  return (
    <Avatar className="rounded-lg">
      <AvatarFallback
        aria-hidden={isDecorative ? true : undefined}
        className="rounded-lg"
      >
        {userInitial(displayName)}
      </AvatarFallback>
    </Avatar>
  );
}

export function UserMenu({ user }: UserMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          className="h-auto max-w-64 gap-2 px-2 py-1"
          type="button"
          variant="ghost"
        >
          <UserAvatar displayName={user.displayName} isDecorative />
          <span className="truncate text-sm font-medium">
            {user.displayName}
          </span>
          <span className="sr-only">{copy.shell.userMenu}</span>
          <ChevronDownIcon aria-hidden className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        aria-label={copy.shell.userMenu}
        className="w-auto min-w-56 rounded-lg"
      >
        <DropdownMenuLabel className="flex items-center gap-2 p-1.5 font-normal">
          <UserAvatar displayName={user.displayName} />
          <div className="grid min-w-0 text-start text-sm leading-tight">
            <span className="truncate font-medium">{user.displayName}</span>
            <span className="text-muted-foreground truncate text-xs" dir="ltr">
              {user.email}
            </span>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <LogoutMenuItem />
          </div>
          <ThemeToggleMenuItem />
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
