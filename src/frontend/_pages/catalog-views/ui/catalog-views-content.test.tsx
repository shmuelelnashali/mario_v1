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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CatalogViewsContent } from "./catalog-views-content";
import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { server } from "../../../../../tests/msw/server";
import {
  makeCatalogView,
  makeRulesState,
  rulesAndViewsHandlers,
} from "../../../../../tests/msw/rules-fixtures";
import {
  makeViewDefinition,
  makeViewField,
} from "../../../../../tests/msw/view-source-fixtures";

const PATHNAME = "/catalogs/CAT-TEST-1/views";
const navigation = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  return {
    search: "",
    listeners,
    replace(url: string) {
      this.search = url.split("?")[1] ?? "";
      for (const listener of listeners) listener();
    },
  };
});

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (listener: () => void) => {
    navigation.listeners.add(listener);
    return () => navigation.listeners.delete(listener);
  };
  return {
    usePathname: () => "/catalogs/CAT-TEST-1/views",
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(subscribe, () => navigation.search),
      ),
  };
});

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <CatalogViewsContent catalogId="CAT-TEST-1" />
    </QueryClientProvider>,
    { wrapper: TooltipProvider },
  );
  return client;
}

function stubMe(isSuperAdmin: boolean) {
  server.use(
    http.get("/api/auth/me", () =>
      HttpResponse.json({
        id: "USR-TEST-1",
        email: "user@example.com",
        display_name: "User",
        is_super_admin: isSuperAdmin,
        global_permissions: [],
        memberships: [
          {
            team_id: "TEAM-1",
            title: "Editor",
            permissions: ["edit_catalog_schema"],
          },
        ],
      }),
    ),
  );
}

async function waitForQueries(client: QueryClient) {
  await waitFor(() => {
    const queries = client.getQueryCache().getAll();
    expect(queries.every((query) => query.state.status === "success")).toBe(
      true,
    );
  });
}

beforeEach(() => {
  vi.spyOn(window.history, "replaceState").mockImplementation(
    (_data, _unused, url) => navigation.replace(String(url)),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  navigation.search = "";
});

describe("CatalogViewsContent", () => {
  it("shows the empty state and Super Admin write buttons", async () => {
    stubMe(true);
    server.use(...rulesAndViewsHandlers(makeRulesState()));
    renderPage();

    expect(await screen.findByText(copy.catalogs.views.empty)).toBeVisible();
    expect(
      await screen.findByRole("button", { name: copy.catalogs.views.create }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: copy.catalogs.views.edit }),
    ).toBeDisabled();
  });

  it("lists queries by latest version and hides write buttons for a catalog editor", async () => {
    stubMe(false);
    const rules = makeRulesState({
      views: [
        makeCatalogView({
          id: "VWS-1",
          name: "ROADS_VIEW",
          latest_version: {
            id: "VWV-2",
            view_id: "VWS-1",
            catalog_id: "CAT-TEST-1",
            version_number: 2,
            alias: "Roads",
            description: "Road layer",
            sql_text: "CREATE VIEW X_VIEW AS SELECT 1",
            geometry_field_key: "geom",
            table_ids: [],
            fields: [],
            entity_status: null,
            stream_status: null,
            created_at: "2026-01-01T00:00:00.000Z",
            created_by: null,
          },
        }),
        makeCatalogView({
          id: "VWS-2",
          name: "PARCELS_VIEW",
          latest_version: {
            id: "VWV-3",
            view_id: "VWS-2",
            catalog_id: "CAT-TEST-1",
            version_number: 1,
            alias: "Parcels",
            description: null,
            sql_text: "CREATE VIEW X_VIEW AS SELECT 1",
            geometry_field_key: "geom",
            table_ids: [],
            fields: [],
            entity_status: null,
            stream_status: null,
            created_at: "2026-01-01T00:00:00.000Z",
            created_by: null,
          },
        }),
      ],
    });
    server.use(...rulesAndViewsHandlers(rules));
    const user = userEvent.setup();
    const client = renderPage();

    const roads = await screen.findByRole("button", {
      name: "Roads - ROADS_VIEW",
    });
    expect(roads).toBeVisible();
    expect(roads).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Parcels - PARCELS_VIEW" }),
    ).toBeVisible();
    await waitForQueries(client);
    expect(
      screen.queryByRole("button", { name: copy.catalogs.views.create }),
    ).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Parcels - PARCELS_VIEW" }),
    );
    expect(navigation.search).toBe("view=VWS-2");
    expect(
      screen.getByRole("button", { name: "Parcels - PARCELS_VIEW" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(copy.catalogs.views.selectedName)).toBeVisible();
    expect(screen.getAllByText("PARCELS_VIEW").length).toBeGreaterThan(0);
  });

  it("shows Super Admin write buttons when a query is selected", async () => {
    stubMe(true);
    server.use(
      ...rulesAndViewsHandlers(
        makeRulesState({
          views: [makeCatalogView()],
        }),
      ),
    );
    renderPage();

    expect(
      await screen.findByRole("button", { name: "Roads - ROADS_VIEW" }),
    ).toBeVisible();
    expect(
      await screen.findByRole("button", { name: copy.catalogs.views.create }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: copy.catalogs.views.edit }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: copy.catalogs.views.delete }),
    ).toBeEnabled();
  });

  it("hides write buttons on an archived catalog", async () => {
    stubMe(true);
    const stamp = "2026-01-01T00:00:00.000Z";
    server.use(
      ...rulesAndViewsHandlers(makeRulesState({ views: [makeCatalogView()] })),
      http.get("/api/catalogs/:catalogId", () =>
        HttpResponse.json({
          id: "CAT-TEST-1",
          key: "catalog_one",
          alias: "First Catalog",
          display_name: "Catalog One",
          description: null,
          is_active: false,
          teams: [],
          table_count: 1,
          created_at: stamp,
          updated_at: stamp,
          row_version: 1,
        }),
      ),
    );
    const client = renderPage();

    await screen.findByRole("button", { name: "Roads - ROADS_VIEW" });
    await waitForQueries(client);
    expect(
      screen.queryByRole("button", { name: copy.catalogs.views.create }),
    ).toBeNull();
  });

  it("opens the create form from the Super Admin create button", async () => {
    stubMe(true);
    server.use(...rulesAndViewsHandlers(makeRulesState()));
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole("button", { name: copy.catalogs.views.create }),
    );
    expect(
      await screen.findByRole("heading", {
        name: copy.catalogs.views.form.createTitle,
      }),
    ).toBeVisible();
  });

  it("refreshes the list and selects the query after saving a version", async () => {
    stubMe(true);
    stubViewFields();
    const base = makeCatalogView({ id: "VWS-2", name: "ZONES_VIEW" });
    const zones = makeCatalogView({
      ...base,
      latest_version: {
        ...base.latest_version,
        alias: "Zones",
        sql_text: "CREATE VIEW ZONES_VIEW AS SELECT 1",
        geometry_field_key: "geom",
        table_ids: ["CTB-TEST-1"],
        fields: VIEW_FIELDS.map((field, index) => ({
          field_key: field.key,
          sort_order: index,
        })),
      },
    });
    server.use(
      ...rulesAndViewsHandlers(
        makeRulesState({ views: [makeCatalogView(), zones] }),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole("button", { name: "Zones - ZONES_VIEW" }),
    );
    await user.click(
      await screen.findByRole("button", { name: copy.catalogs.views.edit }),
    );
    const alias = await screen.findByLabelText(copy.catalogs.views.form.alias);
    await user.clear(alias);
    await user.type(alias, "Areas");
    await user.click(screen.getByRole("button", { name: copy.common.save }));
    await user.click(
      await screen.findByRole("button", {
        name: copy.catalogs.views.form.changesConfirm,
      }),
    );

    const saved = await screen.findByRole("button", {
      name: "Areas - ZONES_VIEW",
    });
    expect(saved).toHaveAttribute("aria-pressed", "true");
    expect(navigation.search).toBe("view=VWS-2");
    expect(screen.getByText("2")).toBeVisible();
  });

  it("removes a query from the list after its only version is deleted", async () => {
    stubMe(true);
    server.use(
      ...rulesAndViewsHandlers(makeRulesState({ views: [makeCatalogView()] })),
    );
    navigation.search = "view=VWS-1";
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole("button", { name: "Roads - ROADS_VIEW" });
    await user.click(
      await screen.findByRole("button", { name: copy.catalogs.views.delete }),
    );
    await user.click(screen.getByRole("button", { name: copy.common.cancel }));
    expect(screen.queryByRole("alertdialog")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: copy.catalogs.views.delete }),
    );
    const dialog = screen.getByRole("alertdialog");
    await within(dialog).findByLabelText(copy.catalogs.views.form.version);
    await user.click(
      within(dialog).getByRole("button", { name: copy.common.delete }),
    );

    expect(await screen.findByText(copy.catalogs.views.empty)).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
    expect(navigation.search).toBe("");
  });

  it("opens the query named in the URL and shows its alias as written", async () => {
    stubMe(false);
    const base = makeCatalogView({ id: "VWS-2", name: "ZONES_VIEW" });
    const zones = {
      ...base,
      latest_version: { ...base.latest_version, alias: "$& {name}" },
    };
    server.use(
      ...rulesAndViewsHandlers(
        makeRulesState({ views: [makeCatalogView(), zones] }),
      ),
    );
    navigation.replace(`${PATHNAME}?view=VWS-2`);
    renderPage();

    expect(
      await screen.findByRole("button", { name: "$& {name} - ZONES_VIEW" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("renders server-loaded data without requesting it again", async () => {
    stubMe(false);
    const requested: string[] = [];
    const record = ({ request }: { request: Request }) => {
      requested.push(new URL(request.url).pathname);
      return HttpResponse.json({ items: [] });
    };
    server.use(
      http.get("/api/catalogs/:catalogId/views", record),
      http.get("/api/catalogs/:catalogId/tables", record),
      http.get("/api/catalogs/:catalogId/fields", record),
      http.get("/api/field-definitions", record),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    });
    render(
      <QueryClientProvider client={client}>
        <CatalogViewsContent
          catalogId="CAT-TEST-1"
          initialData={{
            views: { items: [makeCatalogView()] },
            tables: { items: [] },
            tableFields: { items: [] },
            definitions: { items: [] },
          }}
        />
      </QueryClientProvider>,
    );

    expect(
      screen.getByRole("button", { name: "Roads - ROADS_VIEW" }),
    ).toBeVisible();
    await waitForQueries(client);
    expect(requested).toEqual([]);
  });

  it("retries loading the list after a failure", async () => {
    stubMe(false);
    server.use(
      http.get("/api/catalogs/:catalogId/views", () =>
        HttpResponse.json(
          { detail: "Failed", trace_id: "trace-list" },
          { status: 500 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText("trace-list")).toBeVisible();
    server.use(...rulesAndViewsHandlers(makeRulesState()));
    await user.click(screen.getByRole("button", { name: copy.common.retry }));
    expect(await screen.findByText(copy.catalogs.views.empty)).toBeVisible();
  });
});

const VIEW_FIELDS = [
  { key: "entity_id", type: "guid" },
  { key: "last_update_mizpe", type: "date" },
  { key: "geom", type: "wkt" },
] as const;

function stubViewFields() {
  server.use(
    http.get("/api/field-definitions", () =>
      HttpResponse.json({
        items: VIEW_FIELDS.map((field) => makeViewDefinition(field.key)),
      }),
    ),
    http.get("/api/catalogs/:catalogId/fields", () =>
      HttpResponse.json({
        items: VIEW_FIELDS.map((field) =>
          makeViewField("CTB-TEST-1", field.key, { data_type: field.type }),
        ),
      }),
    ),
  );
}
