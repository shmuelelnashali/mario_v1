import { Suspense, type ReactNode } from "react";
import { cookies, headers } from "next/headers";

import { requirePageUser } from "@/_app/require-page-user.server";
import { UnauthorizedError } from "@/core/errors";
import { loginHref } from "@/shared/lib/login-href";
import { LoginRedirect } from "@/shared/ui/login-redirect";
import { SIDEBAR_COOKIE_NAME } from "@/shared/ui/sidebar";
import { AppShell } from "@/widgets/app-shell";

type AppLayoutProps = {
  children: ReactNode;
};

type PageUser = Awaited<ReturnType<typeof requirePageUser>>;

export default function AppLayout({ children }: AppLayoutProps) {
  return (
    <Suspense fallback={<div className="bg-background min-h-svh" />}>
      <AuthenticatedAppShell>{children}</AuthenticatedAppShell>
    </Suspense>
  );
}

async function AuthenticatedAppShell({ children }: { children: ReactNode }) {
  let user: PageUser | undefined;
  let unauthorizedLoginHref: string | undefined;

  try {
    user = await requirePageUser();
  } catch (error) {
    if (!(error instanceof UnauthorizedError)) {
      throw error;
    }
    const headerStore = await headers();
    unauthorizedLoginHref = loginHref(headerStore.get("x-mario-pathname"));
  }

  if (!user) {
    return <LoginRedirect href={unauthorizedLoginHref ?? loginHref()} />;
  }

  const cookieStore = await cookies();
  // Missing cookie = open (first visit). Only an explicit "false" collapses.
  const isSidebarDefaultOpen =
    cookieStore.get(SIDEBAR_COOKIE_NAME)?.value !== "false";

  return (
    <AppShell
      defaultOpen={isSidebarDefaultOpen}
      user={{
        displayName: user.displayName,
        email: user.email,
      }}
    >
      {children}
    </AppShell>
  );
}
