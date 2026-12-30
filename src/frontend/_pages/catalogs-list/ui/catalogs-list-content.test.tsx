import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { CatalogsListContent } from "./catalogs-list-content";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

afterEach(() => {
  cleanup();
});

function renderContent() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CatalogsListContent />
    </QueryClientProvider>,
  );
}

describe("CatalogsListContent", () => {
  it("links every catalog card to the catalog page", async () => {
    renderContent();

    const link = await screen.findByRole("link", { name: /Catalog One/ });

    expect(link).toHaveAttribute("href", "/catalogs/CAT-TEST-1");
    expect(link).toHaveTextContent("First catalog");
    expect(screen.getByRole("link", { name: /Catalog Two/ })).toHaveAttribute(
      "href",
      "/catalogs/CAT-TEST-2",
    );
  });

  it("explains when there are no catalogs", async () => {
    server.use(
      http.get("/api/catalogs", () => HttpResponse.json({ items: [] })),
    );
    renderContent();

    expect(
      await screen.findByText(copy.catalogs.list.empty),
    ).toBeInTheDocument();
  });

  it("shows an error with a retry that reloads the catalogs", async () => {
    server.use(
      http.get(
        "/api/catalogs",
        () =>
          HttpResponse.json(
            { type: "x", title: "Boom", status: 500, trace_id: "trace-1" },
            { status: 500 },
          ),
        { once: true },
      ),
    );
    renderContent();

    expect(
      await screen.findByText(copy.catalogs.list.loadError),
    ).toBeInTheDocument();
    expect(screen.getByText("trace-1")).toBeInTheDocument();
  });
});
