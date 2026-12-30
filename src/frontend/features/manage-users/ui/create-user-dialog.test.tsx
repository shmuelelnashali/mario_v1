import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CreateUserDialog } from "./create-user-dialog";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

const createCopy = copy.adminUsers.create;

function renderDialog(input: {
  isSuperAdmin: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <CreateUserDialog
        isSuperAdmin={input.isSuperAdmin}
        onOpenChange={input.onOpenChange ?? vi.fn()}
        open
        teams={[{ id: "TEM-A", name: "Alpha" }]}
      />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
});

describe("CreateUserDialog", () => {
  it("requires a team for managers and creates when valid", async () => {
    const onOpenChange = vi.fn();
    let createdBody: unknown;
    server.use(
      http.post("/api/users", async ({ request }) => {
        createdBody = await request.json();
        return HttpResponse.json(
          {
            id: "USR-NEW",
            email: "new@example.com",
            display_name: "New",
            is_super_admin: false,
            disabled_at: null,
            created_at: "2024-01-01T00:00:00.000Z",
            global_permissions: [],
            memberships: [],
          },
          { status: 201 },
        );
      }),
    );
    const user = userEvent.setup();
    renderDialog({ isSuperAdmin: false, onOpenChange });

    await user.type(
      screen.getByRole("textbox", { name: createCopy.displayName }),
      "New",
    );
    await user.type(
      screen.getByRole("textbox", { name: createCopy.email }),
      "new@example.com",
    );
    await user.type(screen.getByLabelText(createCopy.password), "password12");
    await user.click(screen.getByRole("button", { name: createCopy.submit }));
    expect(
      await screen.findByText(createCopy.teamRequired),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: createCopy.team }));
    await user.click(screen.getByRole("option", { name: "Alpha" }));
    await user.click(screen.getByRole("button", { name: createCopy.submit }));

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(createdBody).toEqual(
      expect.objectContaining({
        email: "new@example.com",
        team_id: "TEM-A",
        is_super_admin: false,
      }),
    );
  });

  it("hides the super-admin checkbox for managers", () => {
    renderDialog({ isSuperAdmin: false });
    expect(
      screen.queryByRole("checkbox", { name: createCopy.isSuperAdmin }),
    ).not.toBeInTheDocument();
  });

  it("shows a team required error when toggling a permission without a team", async () => {
    const user = userEvent.setup();
    renderDialog({ isSuperAdmin: false });

    await user.click(
      screen.getByRole("checkbox", {
        name: copy.adminUsers.particularActions.upload,
      }),
    );

    expect(
      await screen.findByText(createCopy.teamRequired),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", {
        name: copy.adminUsers.particularActions.upload,
      }),
    ).not.toBeChecked();
  });

  it("allows selecting multiple team permissions at create time", async () => {
    let createdBody: unknown;
    server.use(
      http.post("/api/users", async ({ request }) => {
        createdBody = await request.json();
        return HttpResponse.json(
          {
            id: "USR-NEW",
            email: "new@example.com",
            display_name: "New",
            is_super_admin: false,
            disabled_at: null,
            created_at: "2024-01-01T00:00:00.000Z",
            global_permissions: [],
            memberships: [],
          },
          { status: 201 },
        );
      }),
    );
    const user = userEvent.setup();
    renderDialog({ isSuperAdmin: false });

    await user.type(
      screen.getByRole("textbox", { name: createCopy.displayName }),
      "New",
    );
    await user.type(
      screen.getByRole("textbox", { name: createCopy.email }),
      "new@example.com",
    );
    await user.type(screen.getByLabelText(createCopy.password), "password12");
    await user.click(screen.getByRole("combobox", { name: createCopy.team }));
    await user.click(screen.getByRole("option", { name: "Alpha" }));
    await user.click(
      screen.getByRole("checkbox", {
        name: copy.adminUsers.particularActions.upload,
      }),
    );
    await user.click(
      screen.getByRole("checkbox", {
        name: copy.adminUsers.particularActions.view_datasets,
      }),
    );
    await user.click(screen.getByRole("button", { name: createCopy.submit }));

    await waitFor(() => {
      expect(createdBody).toEqual(
        expect.objectContaining({
          particular_actions: ["upload", "view_datasets"],
        }),
      );
    });
  });
});
