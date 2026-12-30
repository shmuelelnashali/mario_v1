import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CatalogShell } from "./catalog-shell";
import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { server } from "../../../../../tests/msw/server";

const navigation = vi.hoisted(() => ({
  pathname: "/catalogs/CAT-TEST-1",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ replace: navigation.replace }),
}));

afterEach(() => {
  cleanup();
  navigation.pathname = "/catalogs/CAT-TEST-1";
  navigation.replace.mockClear();
});

function renderShell(catalogId = "CAT-TEST-1") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <CatalogShell catalogId={catalogId}>
          <p>Tab content</p>
        </CatalogShell>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("CatalogShell", () => {
  it("shows the content of the active tab without a header above the tabs", async () => {
    renderShell();

    expect(await screen.findByRole("tablist")).toBeInTheDocument();
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Tab content");
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.common.edit }),
    ).not.toBeInTheDocument();
  });

  it("renders the five tabs in order as links to their routes", async () => {
    renderShell();

    const tabs = await screen.findAllByRole("tab");

    expect(tabs.map((tab) => tab.textContent)).toEqual([
      copy.catalogs.tabs.details,
      copy.catalogs.tabs.tables,
      copy.catalogs.tabs.fields,
      copy.catalogs.tabs.views,
    ]);
    expect(tabs.map((tab) => tab.getAttribute("href"))).toEqual([
      "/catalogs/CAT-TEST-1",
      "/catalogs/CAT-TEST-1/tables",
      "/catalogs/CAT-TEST-1/fields",
      "/catalogs/CAT-TEST-1/views",
    ]);
  });

  it("selects the details tab by default and the matching tab for nested routes", async () => {
    renderShell();
    expect(
      await screen.findByRole("tab", { name: copy.catalogs.tabs.details }),
    ).toHaveAttribute("aria-selected", "true");
    cleanup();

    navigation.pathname = "/catalogs/CAT-TEST-1/tables";
    renderShell();

    expect(
      await screen.findByRole("tab", { name: copy.catalogs.tabs.tables }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("tab", { name: copy.catalogs.tabs.details }),
    ).toHaveAttribute("aria-selected", "false");
  });

  it("shows a not-found state instead of tabs for a missing catalog", async () => {
    renderShell("CAT-MISSING");

    expect(
      await screen.findByText(copy.catalogs.shell.notFoundTitle),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: copy.common.backHome }),
    ).toHaveAttribute("href", "/");
  });

  it("shows the load error with a retry that recovers", async () => {
    server.use(
      http.get("/api/catalogs/:catalogId", () =>
        HttpResponse.json(
          { type: "x", title: "Boom", status: 500, trace_id: "trace-9" },
          { status: 500 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderShell();

    // The hook retries once (1s backoff) before surfacing the error.
    expect(
      await screen.findByText(
        copy.catalogs.shell.loadError,
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("trace-9")).toBeInTheDocument();

    server.resetHandlers();
    await user.click(screen.getByRole("button", { name: copy.common.retry }));

    expect(await screen.findByRole("tablist")).toBeInTheDocument();
  });
});
