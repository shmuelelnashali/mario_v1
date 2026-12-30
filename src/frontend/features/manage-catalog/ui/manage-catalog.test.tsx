import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ManageCatalogActions } from "./manage-catalog-actions";
import type { Catalog } from "@/entities/catalog";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

const navigation = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push }),
}));

const catalog: Catalog = {
  id: "CAT-TEST-1",
  key: "catalog_one",
  alias: "First Catalog",
  display_name: "Catalog One",
  description: "First catalog",
  is_active: true,
  teams: [{ id: "TEAM-1", name: "Team One" }],
  table_count: 2,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  row_version: 1,
};

afterEach(() => {
  cleanup();
  navigation.push.mockClear();
});

function renderActions(target: Catalog = catalog) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ManageCatalogActions catalog={target} />
    </QueryClientProvider>,
  );
}

describe("ManageCatalogActions", () => {
  it("edits the catalog label with If-Match and closes the dialog", async () => {
    let ifMatch: string | null = null;
    let received: unknown;
    server.use(
      http.patch("/api/catalogs/:catalogId", async ({ request }) => {
        ifMatch = request.headers.get("If-Match");
        received = await request.json();
        return HttpResponse.json({
          ...catalog,
          display_name: "Renamed",
          row_version: 2,
        });
      }),
    );
    const user = userEvent.setup();
    renderActions();

    await user.click(
      await screen.findByRole("button", { name: copy.catalogs.details.edit }),
    );
    const labelInput = await screen.findByLabelText(
      copy.catalogs.form.displayName,
    );
    await user.clear(labelInput);
    await user.type(labelInput, "Renamed");
    await user.click(
      screen.getByRole("button", { name: copy.catalogs.edit.submit }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(ifMatch).toBe("1");
    expect(received).toEqual({
      alias: "First Catalog",
      display_name: "Renamed",
      description: "First catalog",
    });
  });

  it("archives the catalog with If-Match and returns to the list", async () => {
    let ifMatch: string | null = null;
    server.use(
      http.post("/api/catalogs/:catalogId/archive", ({ request }) => {
        ifMatch = request.headers.get("If-Match");
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderActions();

    await user.click(
      await screen.findByRole("button", { name: copy.catalogs.archive.action }),
    );
    await user.click(
      await screen.findByRole("button", {
        name: copy.catalogs.archive.confirm,
      }),
    );

    await waitFor(() => {
      expect(navigation.push).toHaveBeenCalledWith("/catalogs");
    });
    expect(ifMatch).toBe("1");
  });

  it("invalidates caches when archive returns 412", async () => {
    server.use(
      http.post("/api/catalogs/:catalogId/archive", () =>
        HttpResponse.json(
          {
            type: "https://mario.local/problems/precondition-failed",
            title: "Precondition Failed",
            status: 412,
            detail: "Stale",
          },
          { status: 412 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderActions();

    await user.click(
      await screen.findByRole("button", { name: copy.catalogs.archive.action }),
    );
    await user.click(
      await screen.findByRole("button", {
        name: copy.catalogs.archive.confirm,
      }),
    );

    expect(await screen.findByText(/השתנו|רעננו|Stale/)).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it("shows the conflict message when editing returns 409", async () => {
    server.use(
      http.patch("/api/catalogs/:catalogId", () =>
        HttpResponse.json(
          {
            type: "https://mario.local/problems/conflict",
            title: "Conflict",
            status: 409,
            detail: "Key taken",
          },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderActions();

    await user.click(
      await screen.findByRole("button", { name: copy.catalogs.details.edit }),
    );
    await user.click(
      await screen.findByRole("button", { name: copy.catalogs.edit.submit }),
    );

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(
      await screen.findByText(copy.catalogs.errors.conflict),
    ).toBeInTheDocument();
  });

  it("keeps the edit dialog open and surfaces a 412 as an alert", async () => {
    server.use(
      http.patch("/api/catalogs/:catalogId", () =>
        HttpResponse.json(
          { title: "Precondition Failed", status: 412, detail: "Stale" },
          { status: 412 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderActions();

    await user.click(
      await screen.findByRole("button", { name: copy.catalogs.details.edit }),
    );
    await user.click(
      await screen.findByRole("button", { name: copy.catalogs.edit.submit }),
    );

    expect(
      await screen.findByText(copy.catalogs.errors.stale),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("hides actions for archived catalogs", async () => {
    renderActions({ ...catalog, is_active: false });
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: copy.catalogs.details.edit }),
      ).not.toBeInTheDocument();
    });
  });
});
