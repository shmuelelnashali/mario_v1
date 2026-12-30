import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EditUserDialog } from "./edit-user-dialog";
import type { UserListItem } from "@/entities/user";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

const createCopy = copy.adminUsers.create;
const editCopy = copy.adminUsers.edit;
const adminCopy = copy.adminUsers;

const sampleUser: UserListItem = {
  id: "USR-1",
  email: "ada@example.com",
  display_name: "Ada",
  is_super_admin: false,
  disabled_at: null,
  created_at: "2024-01-01T00:00:00.000Z",
  global_permissions: [],
  memberships: [
    {
      team_id: "TEM-A",
      team_name: "Alpha",
      title: null,
      permissions: ["upload"],
    },
  ],
};

function renderDialog(input: {
  allowSensitive: boolean;
  user?: UserListItem;
  onOpenChange?: (open: boolean) => void;
}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <EditUserDialog
        allowSensitive={input.allowSensitive}
        onOpenChange={input.onOpenChange ?? vi.fn()}
        open
        teams={[{ id: "TEM-A", name: "Alpha" }]}
        user={input.user ?? sampleUser}
      />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
});

describe("EditUserDialog", () => {
  it("patches display name and closes", async () => {
    const onOpenChange = vi.fn();
    let patchedBody: unknown;
    server.use(
      http.patch("/api/users/:userId", async ({ request }) => {
        patchedBody = await request.json();
        return HttpResponse.json({
          ...sampleUser,
          display_name: "Ada Lovelace",
        });
      }),
    );
    const user = userEvent.setup();
    renderDialog({ allowSensitive: false, onOpenChange });

    const nameField = screen.getByRole("textbox", {
      name: createCopy.displayName,
    });
    await user.clear(nameField);
    await user.type(nameField, "Ada Lovelace");
    await user.click(screen.getByRole("button", { name: editCopy.submit }));

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(patchedBody).toEqual({ display_name: "Ada Lovelace" });
  });

  it("toggles a particular permission for the selected team", async () => {
    let permissionBody: unknown;
    server.use(
      http.put(
        "/api/teams/:teamId/members/:userId/permissions",
        async ({ request }) => {
          permissionBody = await request.json();
          return HttpResponse.json({ ok: true });
        },
      ),
      http.get("/api/users", () =>
        HttpResponse.json({ items: [sampleUser], next_cursor: null }),
      ),
    );
    const user = userEvent.setup();
    renderDialog({ allowSensitive: false });

    await user.click(
      screen.getByRole("checkbox", {
        name: adminCopy.particularActions.view_datasets,
      }),
    );

    await waitFor(() => {
      expect(permissionBody).toEqual({ action: "view_datasets" });
    });
  });

  it("shows a team required error when toggling a permission without a team", async () => {
    const user = userEvent.setup();
    renderDialog({
      allowSensitive: false,
      user: { ...sampleUser, memberships: [] },
    });

    await user.click(
      screen.getByRole("checkbox", {
        name: adminCopy.particularActions.upload,
      }),
    );

    expect(
      await screen.findByText(createCopy.teamRequired),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", {
        name: adminCopy.particularActions.upload,
      }),
    ).not.toBeChecked();
  });

  it("shows sensitive fields for super admins and toggles a global", async () => {
    let globalBody: unknown;
    server.use(
      http.put("/api/users/:userId/global-permissions", async ({ request }) => {
        globalBody = await request.json();
        return HttpResponse.json({ ok: true });
      }),
    );
    const user = userEvent.setup();
    renderDialog({
      allowSensitive: true,
      user: { ...sampleUser, is_super_admin: true },
    });

    expect(
      screen.getByRole("checkbox", { name: editCopy.disabled }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: createCopy.isSuperAdmin }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("checkbox", {
        name: `${editCopy.globalToggle}: ${adminCopy.globalActions.approve_field_standards}`,
      }),
    );

    await waitFor(() => {
      expect(globalBody).toEqual({ action: "approve_field_standards" });
    });
  });
});
