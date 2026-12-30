import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { AddCatalogTableButton } from "./add-catalog-table-button";
import { CatalogTableActions } from "./catalog-table-actions";
import type { CatalogTable } from "@/entities/catalog";
import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { server } from "../../../../../tests/msw/server";

const table: CatalogTable = {
  id: "CTB-TEST-1",
  catalog_id: "CAT-TEST-1",
  key: "roads",
  alias: "Road Network",
  display_name: "Roads",
  sde_owner: "",
  sde_password: "",
  description: null,
  is_active: true,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  row_version: 1,
};

afterEach(() => {
  cleanup();
});

function renderWithQuery(children: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{children}</TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("AddCatalogTableButton", () => {
  async function findAddButton() {
    return screen.findByRole("button", { name: copy.catalogs.tables.add });
  }

  it("creates a table from the form values and closes the dialog", async () => {
    let received: unknown;
    server.use(
      http.post("/api/catalogs/:catalogId/tables", async ({ request }) => {
        received = await request.json();
        return HttpResponse.json(
          { ...table, key: "parcels", display_name: "Parcels" },
          { status: 201 },
        );
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<AddCatalogTableButton catalogId="CAT-TEST-1" />);

    await user.click(await findAddButton());
    await user.type(
      await screen.findByLabelText(copy.catalogs.tables.form.key),
      "parcels",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.tables.form.alias),
      "Parcels EN",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.tables.form.displayName),
      "Parcels",
    );
    await user.click(screen.getByRole("button", { name: copy.common.create }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(received).toEqual({
      key: "parcels",
      alias: "Parcels EN",
      display_name: "Parcels",
      description: null,
      sde_owner: "",
      sde_password: "",
    });
  });

  it("rejects a table key longer than 60 characters on the client", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AddCatalogTableButton catalogId="CAT-TEST-1" />);

    await user.click(await findAddButton());
    await user.type(
      await screen.findByLabelText(copy.catalogs.tables.form.key),
      `a${"b".repeat(60)}`,
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.tables.form.alias),
      "Parcels EN",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.tables.form.displayName),
      "Parcels",
    );
    await user.click(screen.getByRole("button", { name: copy.common.create }));

    expect(
      await screen.findByText(copy.catalogs.tables.form.keyTooLong),
    ).toBeInTheDocument();
  });

  it("shows the duplicate-key error for a 409 and keeps the dialog open", async () => {
    server.use(
      http.post("/api/catalogs/:catalogId/tables", () =>
        HttpResponse.json(
          { type: "conflict", title: "Conflict", status: 409 },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<AddCatalogTableButton catalogId="CAT-TEST-1" />);

    await user.click(await findAddButton());
    await user.type(
      await screen.findByLabelText(copy.catalogs.tables.form.key),
      "roads",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.tables.form.alias),
      "Roads EN",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.tables.form.displayName),
      "Roads",
    );
    await user.click(screen.getByRole("button", { name: copy.common.create }));

    expect(
      await screen.findByText(copy.catalogs.errors.conflict),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows the validation message when the server answers 422", async () => {
    server.use(
      http.post("/api/catalogs/:catalogId/tables", () =>
        HttpResponse.json(
          {
            type: "validation-failed",
            title: "Unprocessable",
            status: 422,
            errors: [{ path: "alias", message: "bad" }],
          },
          { status: 422 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<AddCatalogTableButton catalogId="CAT-TEST-1" />);

    await user.click(await findAddButton());
    await user.type(
      await screen.findByLabelText(copy.catalogs.tables.form.key),
      "parcels",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.tables.form.alias),
      "Parcels EN",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.tables.form.displayName),
      "Parcels",
    );
    await user.click(screen.getByRole("button", { name: copy.common.create }));

    expect(
      await screen.findByText(copy.catalogs.errors.validation),
    ).toBeInTheDocument();
  });
});

describe("CatalogTableActions", () => {
  async function openMenu(user: ReturnType<typeof userEvent.setup>) {
    await user.click(
      await screen.findByRole("button", {
        name: `${copy.catalogs.tables.actions}: Roads`,
      }),
    );
  }

  it("edits the table from the actions menu with its current values prefilled", async () => {
    let received: unknown;
    server.use(
      http.patch(
        "/api/catalogs/:catalogId/tables/:tableId",
        async ({ request }) => {
          received = await request.json();
          return HttpResponse.json({ ...table, display_name: "Highways" });
        },
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(
      <CatalogTableActions catalogId="CAT-TEST-1" table={table} />,
    );

    await openMenu(user);
    await user.click(
      await screen.findByRole("menuitem", { name: copy.common.edit }),
    );
    const label = await screen.findByLabelText(
      copy.catalogs.tables.form.displayName,
    );
    const keyInput = screen.getByLabelText(copy.catalogs.tables.form.key);
    expect(keyInput).toHaveValue("roads");
    expect(keyInput).toBeDisabled();
    expect(label).toHaveValue("Roads");
    await user.clear(label);
    await user.type(label, "Highways");
    await user.click(screen.getByRole("button", { name: copy.common.save }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(received).toEqual({
      alias: "Road Network",
      display_name: "Highways",
      description: null,
      sde_owner: "",
      sde_password: "",
    });
  });

  it("archives the table after confirmation", async () => {
    let hasArchived = false;
    server.use(
      http.get("/api/catalogs/:catalogId", () =>
        HttpResponse.json({
          id: "CAT-TEST-1",
          key: "catalog_one",
          alias: "First Catalog",
          display_name: "Catalog One",
          description: null,
          is_active: true,
          teams: [{ id: "TEAM-1", name: "Team One" }],
          table_count: 1,
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-01T00:00:00.000Z",
          row_version: 1,
        }),
      ),
      http.get("/api/auth/me", () =>
        HttpResponse.json({
          id: "USR-1",
          email: "sa@example.com",
          display_name: "SA",
          is_super_admin: true,
          global_permissions: [],
          memberships: [],
        }),
      ),
      http.delete("/api/catalogs/:catalogId/tables/:tableId", () => {
        hasArchived = true;
        return HttpResponse.json({ ok: true });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(
      <CatalogTableActions catalogId="CAT-TEST-1" table={table} />,
    );

    await openMenu(user);
    await user.click(
      await screen.findByRole("menuitem", {
        name: copy.catalogs.archive.action,
      }),
    );
    const dialog = await screen.findByRole("alertdialog");
    await user.click(
      within(dialog).getByRole("button", {
        name: copy.catalogs.tables.archiveDialog.confirm,
      }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(hasArchived).toBe(true);
  });

  it("keeps the confirmation open with an error when archive fails", async () => {
    server.use(
      http.get("/api/catalogs/:catalogId", () =>
        HttpResponse.json({
          id: "CAT-TEST-1",
          key: "catalog_one",
          alias: "First Catalog",
          display_name: "Catalog One",
          description: null,
          is_active: true,
          teams: [],
          table_count: 1,
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-01T00:00:00.000Z",
          row_version: 1,
        }),
      ),
      http.get("/api/auth/me", () =>
        HttpResponse.json({
          id: "USR-1",
          email: "sa@example.com",
          display_name: "SA",
          is_super_admin: true,
          global_permissions: [],
          memberships: [],
        }),
      ),
      http.delete(
        "/api/catalogs/:catalogId/tables/:tableId",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(
      <CatalogTableActions catalogId="CAT-TEST-1" table={table} />,
    );

    await openMenu(user);
    await user.click(
      await screen.findByRole("menuitem", {
        name: copy.catalogs.archive.action,
      }),
    );
    const dialog = await screen.findByRole("alertdialog");
    await user.click(
      within(dialog).getByRole("button", {
        name: copy.catalogs.tables.archiveDialog.confirm,
      }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      copy.catalogs.errors.generic,
    );
  });
});
