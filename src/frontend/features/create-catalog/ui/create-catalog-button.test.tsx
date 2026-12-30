import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { CreateCatalogButton } from "./create-catalog-button";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

afterEach(() => {
  cleanup();
});

function renderButton() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CreateCatalogButton />
    </QueryClientProvider>,
  );
}

describe("CreateCatalogButton", () => {
  it("shows create for super admins", async () => {
    renderButton();
    expect(
      await screen.findByRole("button", { name: copy.catalogs.create.ariaAdd }),
    ).toBeInTheDocument();
  });

  it("hides create for non-super-admins", async () => {
    server.use(
      http.get("/api/auth/me", () =>
        HttpResponse.json({
          id: "USR-2",
          email: "user@example.com",
          display_name: "User",
          is_super_admin: false,
          global_permissions: [],
          memberships: [],
        }),
      ),
    );
    renderButton();
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: copy.catalogs.create.ariaAdd }),
      ).not.toBeInTheDocument();
    });
  });
});
