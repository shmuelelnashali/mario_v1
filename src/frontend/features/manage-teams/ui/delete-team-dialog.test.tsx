import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DeleteTeamDialog } from "./delete-team-dialog";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

const teamsCopy = copy.adminUsers.teams;

afterEach(() => {
  cleanup();
});

describe("DeleteTeamDialog", () => {
  it("requires an exact name match then deletes", async () => {
    const onOpenChange = vi.fn();
    const onDeleted = vi.fn();
    let isDeleted = false;
    server.use(
      http.delete("/api/teams/:teamId", () => {
        isDeleted = true;
        return HttpResponse.json({ ok: true });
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
        <DeleteTeamDialog
          onDeleted={onDeleted}
          onOpenChange={onOpenChange}
          open
          teamId="TEM-A"
          teamName="Alpha"
        />
      </QueryClientProvider>,
    );

    await user.type(
      screen.getByRole("textbox", { name: teamsCopy.deleteTeamNameLabel }),
      "Wrong",
    );
    await user.click(
      screen.getByRole("button", { name: teamsCopy.deleteTeamNameContinue }),
    );
    expect(
      await screen.findByText(teamsCopy.deleteTeamNameMismatch),
    ).toBeInTheDocument();

    await user.clear(
      screen.getByRole("textbox", { name: teamsCopy.deleteTeamNameLabel }),
    );
    await user.type(
      screen.getByRole("textbox", { name: teamsCopy.deleteTeamNameLabel }),
      "Alpha",
    );
    await user.click(
      screen.getByRole("button", { name: teamsCopy.deleteTeamNameContinue }),
    );

    await user.click(
      await screen.findByRole("button", { name: teamsCopy.deleteTeamConfirm }),
    );

    await waitFor(() => {
      expect(isDeleted).toBe(true);
      expect(onDeleted).toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });
});
