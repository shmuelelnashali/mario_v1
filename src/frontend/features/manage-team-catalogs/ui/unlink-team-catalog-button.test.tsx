import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { UnlinkTeamCatalogButton } from "./unlink-team-catalog-button";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

const teamsCopy = copy.adminUsers.teams;

afterEach(() => {
  cleanup();
});

describe("UnlinkTeamCatalogButton", () => {
  it("confirms and unlinks a catalog from the team", async () => {
    let deletedCatalogId: string | undefined;
    server.use(
      http.delete("/api/teams/:teamId/catalogs/:catalogId", ({ params }) => {
        deletedCatalogId = String(params.catalogId);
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
        <UnlinkTeamCatalogButton
          catalogId="CAT-1"
          catalogName="Sales"
          teamId="TEM-A"
        />
      </QueryClientProvider>,
    );

    await user.click(
      screen.getByRole("button", {
        name: `${teamsCopy.unlinkCatalog}: Sales`,
      }),
    );
    await user.click(
      await screen.findByRole("button", {
        name: teamsCopy.unlinkCatalogConfirm,
      }),
    );

    await waitFor(() => {
      expect(deletedCatalogId).toBe("CAT-1");
    });
  });
});
