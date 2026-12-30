import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CatalogDetailsContent } from "./catalog-details-content";
import { copy } from "@/shared/copy";

afterEach(() => {
  cleanup();
});

function renderContent(catalogId: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CatalogDetailsContent catalogId={catalogId} />
    </QueryClientProvider>,
  );
}

describe("CatalogDetailsContent", () => {
  it("shows the catalog name, description, teams, table count and id", async () => {
    renderContent("CAT-TEST-1");

    expect(await screen.findByText("First catalog")).toBeInTheDocument();
    expect(screen.getByText("Catalog One")).toBeInTheDocument();
    expect(screen.getByText("Team One")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("CAT-TEST-1")).toBeInTheDocument();
  });

  it("explains missing description and teams instead of leaving them blank", async () => {
    renderContent("CAT-TEST-2");

    expect(
      await screen.findByText(copy.catalogs.details.noDescription),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.catalogs.details.noTeams)).toBeInTheDocument();
  });
});
