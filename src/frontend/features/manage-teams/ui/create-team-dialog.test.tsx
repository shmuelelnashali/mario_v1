import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CreateTeamDialog } from "./create-team-dialog";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

const teamsCopy = copy.adminUsers.teams;

afterEach(() => {
  cleanup();
});

describe("CreateTeamDialog", () => {
  it("requires a name and creates a team", async () => {
    const onOpenChange = vi.fn();
    const onCreated = vi.fn();
    server.use(
      http.post("/api/teams", async ({ request }) => {
        const body = await request.json();
        expect(body).toEqual({ name: "Ops" });
        return HttpResponse.json(
          {
            id: "TEM-OPS",
            name: "Ops",
            created_at: "2024-01-01T00:00:00.000Z",
            updated_at: "2024-01-01T00:00:00.000Z",
          },
          { status: 201 },
        );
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
        <CreateTeamDialog
          onCreated={onCreated}
          onOpenChange={onOpenChange}
          open
        />
      </QueryClientProvider>,
    );

    await user.click(
      screen.getByRole("button", { name: teamsCopy.addTeamSubmit }),
    );
    expect(
      await screen.findByText(teamsCopy.addTeamNameRequired),
    ).toBeInTheDocument();

    await user.type(
      screen.getByRole("textbox", { name: teamsCopy.addTeamName }),
      "Ops",
    );
    await user.click(
      screen.getByRole("button", { name: teamsCopy.addTeamSubmit }),
    );

    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith("TEM-OPS");
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });
});
