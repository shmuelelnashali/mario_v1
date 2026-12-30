import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LinkTeamCatalogDialog } from "./link-team-catalog-dialog";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

const teamsCopy = copy.adminUsers.teams;

afterEach(() => {
  cleanup();
});

describe("LinkTeamCatalogDialog", () => {
  it("requires a catalog and links it to the team", async () => {
    const onOpenChange = vi.fn();
    let linkedCatalogId: string | undefined;
    server.use(
      http.put("/api/teams/:teamId/catalogs/:catalogId", ({ params }) => {
        linkedCatalogId = String(params.catalogId);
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
        <LinkTeamCatalogDialog
          linkedCatalogs={[]}
          onOpenChange={onOpenChange}
          open
          teamId="TEM-A"
        />
      </QueryClientProvider>,
    );

    await user.click(
      screen.getByRole("button", { name: teamsCopy.linkCatalogSubmit }),
    );
    expect(
      await screen.findByText(teamsCopy.linkCatalogRequired),
    ).toBeInTheDocument();

    await user.click(
      await screen.findByRole("combobox", {
        name: teamsCopy.linkCatalogSelect,
      }),
    );
    await user.click(
      await screen.findByRole("option", { name: "Catalog One" }),
    );
    await user.click(
      screen.getByRole("button", { name: teamsCopy.linkCatalogSubmit }),
    );

    await waitFor(() => {
      expect(linkedCatalogId).toBe("CAT-TEST-1");
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });
});
