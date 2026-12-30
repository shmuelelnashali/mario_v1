import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getCurrentUser, UnauthorizedError } from "@/modules/identity/public";
import { loginHref } from "@/shared/lib/login-href";

export async function ApiDocsPage() {
  try {
    await getCurrentUser();
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      const headerStore = await headers();
      redirect(loginHref(headerStore.get("x-mario-pathname") ?? "/docs/api"));
    }
    throw error;
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-2xl font-semibold">API docs</h1>
      <p className="text-foreground/70 mt-4">
        OpenAPI contract for Mario Route Handlers.
      </p>
      <p className="mt-2">
        <a className="underline" href="/api/openapi">
          Open OpenAPI document
        </a>
      </p>
    </main>
  );
}
