import type { ReactNode } from "react";

import { DirectionProvider } from "@/shared/ui/direction";
import { Toaster } from "@/shared/ui/sonner";
import { StructureConfirmHost } from "@/shared/ui/structure-confirm-host";
import { TooltipProvider } from "@/shared/ui/tooltip";

import { QueryProvider } from "./query-provider";
import { ThemeProvider } from "./theme-provider";

type AppProvidersProps = {
  children: ReactNode;
};

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <DirectionProvider dir="rtl">
        <QueryProvider>
          <TooltipProvider>{children}</TooltipProvider>
          <StructureConfirmHost />
          <Toaster richColors closeButton position="top-center" dir="rtl" />
        </QueryProvider>
      </DirectionProvider>
    </ThemeProvider>
  );
}
