import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AdminUsersShell } from "./admin-users-shell";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/users",
}));

function renderShell() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminUsersShell>
        <p>Users body</p>
      </AdminUsersShell>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
});

describe("AdminUsersShell", () => {
  it("blocks users without admin scope", async () => {
    server.use(
      http.get("/api/auth/me", () =>
        HttpResponse.json({
          id: "USR-VIEW",
          email: "view@example.com",
          display_name: "Viewer",
          is_super_admin: false,
          global_permissions: [],
          memberships: [
            { team_id: "TEM-A", title: null, permissions: ["upload"] },
          ],
        }),
      ),
    );
    renderShell();
    expect(
      await screen.findByRole("heading", {
        name: copy.adminUsers.forbiddenTitle,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Users body")).not.toBeInTheDocument();
  });

  it("shows tabs for a permission manager", async () => {
    server.use(
      http.get("/api/auth/me", () =>
        HttpResponse.json({
          id: "USR-MGR",
          email: "mgr@example.com",
          display_name: "Manager",
          is_super_admin: false,
          global_permissions: [],
          memberships: [
            {
              team_id: "TEM-A",
              title: null,
              permissions: ["manage_permissions"],
            },
          ],
        }),
      ),
    );
    renderShell();
    expect(
      await screen.findByRole("tab", { name: copy.adminUsers.tabs.users }),
    ).toHaveAttribute("href", "/admin/users");
    expect(screen.getByText("Users body")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.adminUsers.title }),
    ).not.toBeInTheDocument();
  });

  it("shows an error state when /me fails", async () => {
    server.use(
      http.get("/api/auth/me", () =>
        HttpResponse.json(
          { title: "Internal Server Error", status: 500 },
          { status: 500 },
        ),
      ),
    );
    renderShell();
    expect(
      await screen.findByRole("heading", {
        name: copy.adminUsers.sessionLoadError,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.adminUsers.forbiddenTitle }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Users body")).not.toBeInTheDocument();
  });
});
