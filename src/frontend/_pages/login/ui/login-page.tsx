import { redirect } from "next/navigation";

import { LoginForm } from "@/features/auth";
import { getCurrentUser, UnauthorizedError } from "@/modules/identity/public";
import { copy } from "@/shared/copy";
import { safeNextPath } from "@/shared/lib/safe-next-path";
import { BrandLogo } from "@/shared/ui/brand-logo";

type LoginPageProps = {
  next?: string | string[];
};

function firstSearchValue(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

export async function LoginPage({ next }: LoginPageProps) {
  const nextPath = safeNextPath(firstSearchValue(next));

  try {
    await getCurrentUser();
    redirect(nextPath);
  } catch (error) {
    if (!(error instanceof UnauthorizedError)) {
      throw error;
    }
  }

  return (
    <main className="bg-background flex min-h-svh flex-col items-center justify-center px-6 py-12">
      <div className="border-border bg-card w-full max-w-sm rounded-xl border p-8 shadow-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <BrandLogo className="drop-shadow-sm" priority size={96} />
          <p className="text-muted-foreground text-sm font-medium tracking-wide">
            {copy.appName}
          </p>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">
            {copy.auth.title}
          </h1>
          <p className="text-muted-foreground text-sm">{copy.auth.subtitle}</p>
        </div>
        <LoginForm nextPath={nextPath} />
      </div>
    </main>
  );
}
