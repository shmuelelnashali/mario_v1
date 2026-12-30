import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { CatalogTablesContent } from "./catalog-tables-content";
import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { server } from "../../../../../tests/msw/server";

afterEach(() => {
  cleanup();
});

function renderContent(catalogId: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <CatalogTablesContent catalogId={catalogId} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("CatalogTablesContent", () => {
  it("renders a card per table with its single identity field", async () => {
    renderContent("CAT-TEST-1");

    const items = await screen.findAllByRole("listitem");

    expect(items).toHaveLength(2);
    const roads = items[0] as HTMLElement;
    expect(within(roads).getByText("Roads")).toBeInTheDocument();
    expect(within(roads).getByText("roads_id")).toBeInTheDocument();
    const buildings = items[1] as HTMLElement;
    expect(within(buildings).getByText("buildings_id")).toBeInTheDocument();
    expect(within(buildings).getByText("All buildings")).toBeInTheDocument();
  });

  it("offers adding a table from the header when tables exist", async () => {
    renderContent("CAT-TEST-1");

    await screen.findAllByRole("listitem");

    expect(
      await screen.findByRole("button", { name: copy.catalogs.tables.add }),
    ).toBeInTheDocument();
  });

  it("shows an empty state with an add action when the catalog has no tables", async () => {
    renderContent("CAT-TEST-2");

    expect(
      await screen.findByText(copy.catalogs.tables.empty),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: copy.catalogs.tables.add }),
    ).toBeInTheDocument();
  });

  it("shows an error with a retry that reloads the tables", async () => {
    server.use(
      http.get(
        "/api/catalogs/:catalogId/tables",
        () => new HttpResponse(null, { status: 500 }),
        { once: true },
      ),
    );
    const user = userEvent.setup();
    renderContent("CAT-TEST-1");

    expect(
      await screen.findByText(copy.catalogs.tables.loadError),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: copy.common.retry }));

    expect(await screen.findAllByRole("listitem")).toHaveLength(2);
  });
});
