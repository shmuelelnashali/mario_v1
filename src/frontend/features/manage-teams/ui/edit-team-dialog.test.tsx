import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EditTeamDialog } from "./edit-team-dialog";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

const teamsCopy = copy.adminUsers.teams;

afterEach(() => {
  cleanup();
});

describe("EditTeamDialog", () => {
  it("requires a name and patches the team", async () => {
    const onOpenChange = vi.fn();
    let patchedBody: unknown;
    server.use(
      http.patch("/api/teams/:teamId", async ({ request }) => {
        patchedBody = await request.json();
        return HttpResponse.json({
          id: "TEM-A",
          name: "Ops",
          created_at: "2024-01-01T00:00:00.000Z",
          updated_at: "2024-01-02T00:00:00.000Z",
        });
      }),
    );
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <EditTeamDialog
          onOpenChange={onOpenChange}
          open
          teamId="TEM-A"
          teamName="Alpha"
        />
      </QueryClientProvider>,
    );

    const nameField = screen.getByRole("textbox", {
      name: teamsCopy.addTeamName,
    });
    await user.clear(nameField);
    await user.click(
      screen.getByRole("button", { name: teamsCopy.editTeamSubmit }),
    );
    expect(
      await screen.findByText(teamsCopy.addTeamNameRequired),
    ).toBeInTheDocument();

    await user.type(nameField, "Ops");
    await user.click(
      screen.getByRole("button", { name: teamsCopy.editTeamSubmit }),
    );

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(patchedBody).toEqual({ name: "Ops" });
  });
});
