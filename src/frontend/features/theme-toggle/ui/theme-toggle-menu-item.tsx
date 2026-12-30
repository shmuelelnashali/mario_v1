"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { copy } from "@/shared/copy";
import { DropdownMenuItem } from "@/shared/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

export function ThemeToggleMenuItem() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <DropdownMenuItem
          aria-label={copy.theme.toggle}
          className="size-7 shrink-0 justify-center p-0"
          onSelect={(event) => {
            // Keep the menu open so the user sees the theme change apply.
            event.preventDefault();
            setTheme(resolvedTheme === "dark" ? "light" : "dark");
          }}
        >
          {/* Both icons render on the server; CSS picks one, so no hydration mismatch. */}
          <SunIcon className="hidden dark:block" />
          <MoonIcon className="dark:hidden" />
        </DropdownMenuItem>
      </TooltipTrigger>
      <TooltipContent side="bottom">{copy.theme.toggle}</TooltipContent>
    </Tooltip>
  );
}
