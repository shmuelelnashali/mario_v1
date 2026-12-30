"use client";

import { LogOutIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { logoutCurrentSession } from "../api/auth-session";
import { copy } from "@/shared/copy";
import { cn } from "@/shared/lib/utils";
import { DropdownMenuItem } from "@/shared/ui/dropdown-menu";

function logoutLabel(isPending: boolean, hasError: boolean): string {
  if (isPending) {
    return copy.auth.loggingOut;
  }
  return hasError ? copy.auth.logoutFailed : copy.auth.logout;
}

export function LogoutMenuItem() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function onLogout() {
    setIsPending(true);
    setHasError(false);
    try {
      const result = await logoutCurrentSession();
      if (result.error) {
        setHasError(true);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setHasError(true);
    } finally {
      setIsPending(false);
    }
  }

  return (
    // The failure is shown in the item itself: role="menu" only allows menu items, so a separate alert would be invalid ARIA.
    <DropdownMenuItem
      className={cn(hasError && "text-destructive")}
      disabled={isPending}
      onSelect={(event) => {
        // Keep the menu open so a failed logout stays visible and can be retried.
        event.preventDefault();
        void onLogout();
      }}
    >
      <LogOutIcon />
      {logoutLabel(isPending, hasError)}
    </DropdownMenuItem>
  );
}
