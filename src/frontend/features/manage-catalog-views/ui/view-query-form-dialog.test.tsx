import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ViewQueryFormDialog } from "./view-query-form-dialog";
import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { makeTableField } from "../../../../../tests/msw/standard-fixtures";
import { makeCatalogView } from "../../../../../tests/msw/rules-fixtures";
import { server } from "../../../../../tests/msw/server";

const formCopy = copy.catalogs.views.form;
const TS = "2026-01-01T00:00:00.000Z";

function stubFormSources() {
  server.use(
    http.get("/api/field-definitions", () =>
      HttpResponse.json({
        items: [
          {
            id: "FLD-E",
            key: "entity_id",
            label_he: "Entity id",
            description: null,
            notes: null,
            status: "approved",
            rejection_reason: null,
            proposed_by: "USR-TEST-1",
            proposed_for_catalog_id: "CAT-TEST-1",
            decided_by: "USR-TEST-1",
            decided_at: TS,
            is_system: false,
            created_at: TS,
            updated_at: TS,
            row_version: 1,
          },
          {
            id: "FLD-U",
            key: "last_update_mizpe",
            label_he: "Last update",
            description: null,
            notes: null,
            status: "approved",
            rejection_reason: null,
            proposed_by: "USR-TEST-1",
            proposed_for_catalog_id: "CAT-TEST-1",
            decided_by: "USR-TEST-1",
            decided_at: TS,
            is_system: false,
            created_at: TS,
            updated_at: TS,
            row_version: 1,
          },
          {
            id: "FLD-G",
            key: "geom",
            label_he: "Geometry",
            description: null,
            notes: null,
            status: "approved",
            rejection_reason: null,
            proposed_by: "USR-TEST-1",
            proposed_for_catalog_id: "CAT-TEST-1",
            decided_by: "USR-TEST-1",
            decided_at: TS,
            is_system: false,
            created_at: TS,
            updated_at: TS,
            row_version: 1,
          },
        ],
      }),
    ),
    http.get("/api/catalogs/:catalogId/fields", () =>
      HttpResponse.json({
        items: [
          makeTableField({
            id: "TFD-E",
            field_definition_id: "FLD-E",
            physical_name: "entity_id",
            data_type: "guid",
          }),
          makeTableField({
            id: "TFD-U",
            field_definition_id: "FLD-U",
            physical_name: "last_update_mizpe",
            data_type: "date",
          }),
          makeTableField({
            id: "TFD-G",
            field_definition_id: "FLD-G",
            physical_name: "geom",
            data_type: "wkt",
          }),
        ],
      }),
    ),
  );
}

const VERSIONS_URL = "/api/catalogs/:catalogId/views/:viewId/versions";

function newClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function stubVersions(items: unknown[]) {
  server.use(http.get(VERSIONS_URL, () => HttpResponse.json({ items })));
}

function renderDialog(
  props?: Partial<React.ComponentProps<typeof ViewQueryFormDialog>>,
  client = newClient(),
) {
  render(
    <QueryClientProvider client={client}>
      <ViewQueryFormDialog
        catalogId="CAT-TEST-1"
        existingNames={[]}
        onOpenChange={() => undefined}
        onSaved={() => undefined}
        open
        {...props}
      />
    </QueryClientProvider>,
    { wrapper: TooltipProvider },
  );
  return client;
}

afterEach(() => {
  cleanup();
});

describe("ViewQueryFormDialog", () => {
  it("shows the suffix error when the query name is missing _VIEW", async () => {
    stubFormSources();
    const user = userEvent.setup();
    renderDialog();

    expect(await screen.findByLabelText(formCopy.name)).toBeVisible();
    await user.type(screen.getByLabelText(formCopy.name), "ROADS");
    await user.click(screen.getByRole("button", { name: copy.common.save }));
    expect(await screen.findByText(formCopy.nameSuffix)).toBeVisible();
  });

  it("selects a layer and its fields, then resets geometry when that field is removed", async () => {
    stubFormSources();
    const user = userEvent.setup();
    renderDialog();

    await user.click(await screen.findByRole("button", { name: "Roads" }));
    await user.click(
      screen.getByRole("button", {
        name: `${formCopy.addField}: Entity id (entity_id)`,
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: `${formCopy.addField}: Last update (last_update_mizpe)`,
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: `${formCopy.addField}: Geometry (geom)`,
      }),
    );
    await user.selectOptions(screen.getByLabelText(formCopy.geometry), "geom");
    expect(screen.getByLabelText(formCopy.geometry)).toHaveValue("geom");

    await user.click(
      screen.getByRole("button", {
        name: `${formCopy.removeField}: Geometry`,
      }),
    );
    expect(screen.getByLabelText(formCopy.geometry)).toHaveValue("");
  });

  it("clears the layer error after a failed save once a layer is chosen", async () => {
    stubFormSources();
    const user = userEvent.setup();
    renderDialog();

    await user.click(
      await screen.findByRole("button", { name: copy.common.save }),
    );
    expect(await screen.findByText(formCopy.tablesRequired)).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Roads" }));
    expect(screen.queryByText(formCopy.tablesRequired)).not.toBeInTheDocument();
  });

  it("fills SQL from generate after the required query fields are set", async () => {
    stubFormSources();
    const user = userEvent.setup();
    renderDialog();

    await user.type(await screen.findByLabelText(formCopy.name), "ROADS_VIEW");
    await user.type(screen.getByLabelText(formCopy.alias), "Roads");
    await user.click(screen.getByRole("button", { name: "Roads" }));
    await user.click(
      screen.getByRole("button", {
        name: `${formCopy.addField}: Entity id (entity_id)`,
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: `${formCopy.addField}: Last update (last_update_mizpe)`,
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: `${formCopy.addField}: Geometry (geom)`,
      }),
    );
    await user.selectOptions(screen.getByLabelText(formCopy.geometry), "geom");
    await user.click(screen.getByRole("button", { name: formCopy.generate }));
    expect(await screen.findByLabelText(formCopy.sql)).toHaveValue(
      "CREATE VIEW ROADS_VIEW AS SELECT 1",
    );
  });

  it("does not generate SQL when required query fields are missing", async () => {
    stubFormSources();
    const user = userEvent.setup();
    renderDialog();

    await user.click(
      await screen.findByRole("button", { name: formCopy.generate }),
    );
    expect(await screen.findByText(formCopy.nameRequired)).toBeVisible();
    expect(screen.getByLabelText(formCopy.sql)).toHaveValue("");

    await user.type(screen.getByLabelText(formCopy.name), "ROADS_VIEW");
    expect(screen.queryByText(formCopy.nameRequired)).not.toBeInTheDocument();
  });

  it("asks before replacing existing SQL and keeps it on cancel", async () => {
    stubFormSources();
    const user = userEvent.setup();
    renderDialog();

    await user.type(await screen.findByLabelText(formCopy.name), "ROADS_VIEW");
    await user.type(screen.getByLabelText(formCopy.alias), "Roads");
    await user.click(screen.getByRole("button", { name: "Roads" }));
    await user.click(
      screen.getByRole("button", {
        name: `${formCopy.addField}: Entity id (entity_id)`,
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: `${formCopy.addField}: Last update (last_update_mizpe)`,
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: `${formCopy.addField}: Geometry (geom)`,
      }),
    );
    await user.selectOptions(screen.getByLabelText(formCopy.geometry), "geom");
    await user.type(
      screen.getByLabelText(formCopy.sql),
      "CREATE VIEW OLD AS SELECT 1",
    );
    await user.click(screen.getByRole("button", { name: formCopy.generate }));
    expect(await screen.findByText(formCopy.generateWarning)).toBeVisible();
    await user.click(screen.getByRole("button", { name: copy.common.cancel }));
    expect(screen.getByLabelText(formCopy.sql)).toHaveValue(
      "CREATE VIEW OLD AS SELECT 1",
    );
  });

  it("prefills the latest version when editing", async () => {
    stubFormSources();
    renderDialog({
      view: makeCatalogView({
        latest_version: {
          id: "VWV-1",
          view_id: "VWS-1",
          catalog_id: "CAT-TEST-1",
          version_number: 1,
          alias: "Roads layer",
          description: "Road query",
          sql_text: "CREATE VIEW ROADS_VIEW AS SELECT 1",
          geometry_field_key: "geom",
          table_ids: ["CTB-TEST-1"],
          fields: [
            { field_key: "entity_id", sort_order: 0 },
            { field_key: "last_update_mizpe", sort_order: 1 },
            { field_key: "geom", sort_order: 2 },
          ],
          entity_status: null,
          stream_status: null,
          created_at: "2026-01-01T00:00:00.000Z",
          created_by: null,
        },
      }),
    });

    expect(await screen.findByDisplayValue("ROADS_VIEW")).toBeDisabled();
    expect(screen.getByDisplayValue("Roads layer")).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: `${formCopy.removeField}: Geometry`,
      }),
    ).toBeVisible();
    expect(screen.getByLabelText(formCopy.geometry)).toHaveValue("geom");
  });

  it("saves the edited query and reports the saved view", async () => {
    stubFormSources();
    const bodies: unknown[] = [];
    server.use(
      http.post("/api/catalogs/:catalogId/views", async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(completeView(), { status: 201 });
      }),
    );
    const onSaved = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderDialog({ view: completeView(), onSaved, onOpenChange });

    await user.type(
      await screen.findByLabelText(
        `${formCopy.searchFields} — ${formCopy.availableFields}`,
      ),
      "{Enter}",
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    await confirmEdit(user);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("VWS-1"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(bodies).toEqual([
      {
        name: "ROADS_VIEW",
        alias: "Roads",
        description: null,
        table_ids: ["CTB-TEST-1"],
        field_keys: ["entity_id", "last_update_mizpe", "geom"],
        geometry_field_key: "geom",
        sql_text: "CREATE VIEW ROADS_VIEW AS SELECT 1",
      },
    ]);
  });

  it("shows server validation codes on their fields", async () => {
    stubFormSources();
    stubSaveFailure(422, [{ path: "sql_text", message: "sql_name_mismatch" }]);
    const onSaved = vi.fn();
    const user = userEvent.setup();
    renderDialog({ view: completeView(), onSaved });

    await confirmEdit(user);
    expect(await screen.findByText(formCopy.sqlNameMismatch)).toBeVisible();
    await waitFor(() =>
      expect(screen.getByLabelText(formCopy.sql)).toHaveFocus(),
    );
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("maps other validation failures to the matching field", async () => {
    stubFormSources();
    stubSaveFailure(422, [{ path: "alias", message: "Too big" }]);
    const user = userEvent.setup();
    renderDialog({ view: completeView() });

    await confirmEdit(user);
    expect(
      await screen.findByText(copy.standard.editor.errors.validation),
    ).toBeVisible();
  });

  it("shows a form-level alert when saving fails", async () => {
    stubFormSources();
    stubSaveFailure(403, []);
    const user = userEvent.setup();
    renderDialog({ view: completeView() });

    await confirmEdit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      copy.standard.editor.errors.forbidden,
    );
  });

  it("shows the trace id of an unexpected save failure", async () => {
    stubFormSources();
    server.use(
      http.post("/api/catalogs/:catalogId/views", () =>
        HttpResponse.json(
          { detail: "Failed", trace_id: "trace-save" },
          { status: 500 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderDialog({ view: completeView() });

    await confirmEdit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("trace-save");
  });

  it("shows the trace id of an unexpected generate failure", async () => {
    stubFormSources();
    server.use(
      http.post("/api/catalogs/:catalogId/views/sql", () =>
        HttpResponse.json(
          { detail: "Failed", trace_id: "trace-generate" },
          { status: 500 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderDialog({ view: completeView() });

    await user.clear(await screen.findByLabelText(formCopy.sql));
    await user.click(screen.getByRole("button", { name: formCopy.generate }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "trace-generate",
    );
  });

  it("shows a failed replacement inside the confirmation", async () => {
    stubFormSources();
    server.use(
      http.post("/api/catalogs/:catalogId/views/sql", () =>
        HttpResponse.json({ detail: "Forbidden" }, { status: 403 }),
      ),
    );
    const user = userEvent.setup();
    renderDialog({ view: completeView() });

    await user.click(
      await screen.findByRole("button", { name: formCopy.generate }),
    );
    await user.click(
      await screen.findByRole("button", { name: formCopy.generateConfirm }),
    );
    expect(
      await screen.findByText(copy.standard.editor.errors.forbidden),
    ).toBeVisible();
    expect(screen.getByText(formCopy.generateWarning)).toBeVisible();
  });

  it("saves a new query without a version picker or change review", async () => {
    stubFormSources();
    stubSaveFailure(422, [{ path: "alias", message: "alias_required" }]);
    const onSaved = vi.fn();
    const user = userEvent.setup();
    renderDialog({ onSaved });

    await user.type(await screen.findByLabelText(formCopy.name), "ROADS_VIEW");
    expect(screen.queryByLabelText(formCopy.version)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(formCopy.alias), "Roads");
    await user.click(screen.getByRole("button", { name: "Roads" }));
    await user.click(
      screen.getByRole("button", { name: formCopy.addAllFields }),
    );
    await user.selectOptions(screen.getByLabelText(formCopy.geometry), "geom");
    await user.type(
      screen.getByLabelText(formCopy.sql),
      "CREATE VIEW ROADS_VIEW AS SELECT 1",
    );
    await user.click(screen.getByRole("button", { name: copy.common.save }));
    expect(await screen.findByText(formCopy.aliasRequired)).toBeVisible();
    await waitFor(() =>
      expect(screen.getByLabelText(formCopy.alias)).toHaveFocus(),
    );

    server.use(
      http.post("/api/catalogs/:catalogId/views", () =>
        HttpResponse.json(completeView(), { status: 201 }),
      ),
    );
    await user.click(screen.getByRole("button", { name: copy.common.save }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("VWS-1"));
  });

  it("loads an older version and saves it as a new one after review", async () => {
    stubFormSources();
    const base = completeView();
    const latest = {
      ...base.latest_version,
      id: "VWV-2",
      version_number: 2,
      alias: "Latest roads",
      table_ids: ["CTB-TEST-1"],
      fields: base.latest_version.fields.filter(
        (field) => field.field_key !== "removed",
      ),
    };
    const older = { ...latest, id: "VWV-1", version_number: 1, alias: "Old" };
    const bodies: { alias: string }[] = [];
    server.use(
      http.get("/api/catalogs/:catalogId/views/:viewId/versions", () =>
        HttpResponse.json({ items: [latest, older] }),
      ),
      http.post("/api/catalogs/:catalogId/views", async ({ request }) => {
        bodies.push((await request.json()) as { alias: string });
        return HttpResponse.json(base, { status: 201 });
      }),
    );
    const onSaved = vi.fn();
    const user = userEvent.setup();
    renderDialog({ view: { ...base, latest_version: latest }, onSaved });

    const picker = await screen.findByLabelText(formCopy.version);
    expect(picker).toHaveValue("VWV-2");
    expect(
      within(picker)
        .getAllByRole("option")
        .map((option) => option.getAttribute("value")),
    ).toEqual(["VWV-2", "VWV-1"]);
    expect(within(picker).getByText(formCopy.latestVersion)).toBeVisible();

    await user.click(screen.getByRole("button", { name: copy.common.save }));
    expect(await screen.findByText(formCopy.changesEmpty)).toBeVisible();
    await user.click(screen.getByRole("button", { name: copy.common.cancel }));
    expect(bodies).toHaveLength(0);

    await user.selectOptions(picker, "VWV-1");
    expect(screen.getByLabelText(formCopy.alias)).toHaveValue("Old");

    await user.click(screen.getByRole("button", { name: copy.common.save }));
    const review = await screen.findByRole("alertdialog");
    expect(within(review).getByText("Latest roads")).toBeVisible();
    expect(within(review).getByText("Old")).toBeVisible();
    await user.click(
      within(review).getByRole("button", { name: formCopy.changesConfirm }),
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("VWS-1"));
    expect(bodies.map((body) => body.alias)).toEqual(["Old"]);
  });

  it("opens the newest stored version when the list entry is outdated", async () => {
    stubFormSources();
    const base = completeView();
    const newer = {
      ...base.latest_version,
      id: "VWV-9",
      version_number: 9,
      alias: "Newer",
    };
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    stubVersions([base.latest_version]);
    renderDialog({ view: base }, client);
    expect(await screen.findByLabelText(formCopy.alias)).toHaveValue("Roads");
    cleanup();
    stubVersions([newer, base.latest_version]);
    renderDialog({ view: base }, client);

    expect(await screen.findByLabelText(formCopy.alias)).toHaveValue("Newer");
  });

  it("keeps the edits when a background refresh fails", async () => {
    stubFormSources();
    const view = completeView();
    stubVersions([view.latest_version]);
    const user = userEvent.setup();
    const client = renderDialog({ view });

    const alias = await screen.findByLabelText(formCopy.alias);
    await user.type(alias, " edited");
    server.use(
      http.get(VERSIONS_URL, () =>
        HttpResponse.json({ detail: "Failed" }, { status: 500 }),
      ),
      http.get("/api/catalogs/:catalogId/fields", () =>
        HttpResponse.json({ detail: "Failed" }, { status: 500 }),
      ),
    );
    await client.refetchQueries();

    await waitFor(() => {
      const failed = client
        .getQueryCache()
        .getAll()
        .filter((query) => query.state.status === "error");
      expect(failed).toHaveLength(2);
    });
    expect(screen.queryByText(formCopy.loadError)).not.toBeInTheDocument();
    expect(screen.getByLabelText(formCopy.alias)).toHaveValue("Roads edited");
  });

  it("locks the form and the dialog while SQL is generated", async () => {
    stubFormSources();
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post("/api/catalogs/:catalogId/views/sql", async () => {
        await gate;
        return HttpResponse.json({ detail: "Forbidden" }, { status: 403 });
      }),
    );
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderDialog({ view: completeView(), onOpenChange });

    await user.clear(await screen.findByLabelText(formCopy.sql));
    await user.click(screen.getByRole("button", { name: formCopy.generate }));

    expect(
      await screen.findByRole("button", { name: formCopy.generating }),
    ).toBeDisabled();
    expect(screen.getByLabelText(formCopy.alias)).toBeDisabled();
    expect(screen.getByLabelText(formCopy.version)).toBeDisabled();
    expect(
      screen.getByRole("button", { name: copy.common.save }),
    ).toBeDisabled();
    const row = screen.getByRole("listitem", {
      name: `${formCopy.dragField}: Geometry`,
    });
    expect(row).toHaveAttribute("draggable", "false");
    fireEvent.drop(row, { dataTransfer: { getData: () => "entity_id" } });
    const selected = within(
      screen.getByRole("list", { name: formCopy.selectedFields }),
    ).getAllByRole("listitem");
    expect(selected[0]).toHaveTextContent("entity_id");
    await user.keyboard("{Escape}");
    expect(onOpenChange).not.toHaveBeenCalled();

    release();
    expect(
      await screen.findByText(copy.standard.editor.errors.forbidden),
    ).toBeVisible();
    await user.type(screen.getByLabelText(formCopy.description), "x");
    expect(
      screen.queryByText(copy.standard.editor.errors.forbidden),
    ).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("links group errors and moves focus to the first invalid group", async () => {
    stubFormSources();
    const user = userEvent.setup();
    renderDialog();

    await user.type(await screen.findByLabelText(formCopy.name), "ROADS_VIEW");
    await user.type(screen.getByLabelText(formCopy.alias), "Roads");
    await user.click(screen.getByRole("button", { name: copy.common.save }));

    const tables = screen.getByRole("group", { name: formCopy.tables });
    await waitFor(() => expect(tables).toHaveFocus());
    expect(tables).toHaveAccessibleDescription(formCopy.tablesRequired);
    expect(
      screen.getByRole("group", { name: formCopy.fields }),
    ).toHaveAccessibleDescription(
      `${formCopy.orderWarning} ${formCopy.requiredFields}`,
    );
  });

  it("clears SQL and description errors once they are corrected", async () => {
    stubFormSources();
    const user = userEvent.setup();
    renderDialog({ view: completeView() });

    const sql = await screen.findByLabelText(formCopy.sql);
    await user.clear(sql);
    await user.click(screen.getByRole("button", { name: copy.common.save }));
    expect(await screen.findByText(formCopy.sqlRequired)).toBeVisible();
    await user.type(sql, "CREATE VIEW ROADS_VIEW AS SELECT 1");
    await waitFor(() =>
      expect(screen.queryByText(formCopy.sqlRequired)).not.toBeInTheDocument(),
    );

    const description = screen.getByLabelText(formCopy.description);
    await user.click(description);
    await user.paste("a".repeat(4001));
    expect(await screen.findByText(formCopy.tooLong)).toBeVisible();
    await user.clear(description);
    await waitFor(() =>
      expect(screen.queryByText(formCopy.tooLong)).not.toBeInTheDocument(),
    );
  });

  it("retries loading the version history after a failure", async () => {
    stubFormSources();
    let calls = 0;
    server.use(
      http.get("/api/catalogs/:catalogId/views/:viewId/versions", () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { detail: "Failed", trace_id: "trace-form" },
              { status: 500 },
            )
          : HttpResponse.json({ items: [completeView().latest_version] });
      }),
    );
    const user = userEvent.setup();
    renderDialog({ view: completeView() });

    expect(await screen.findByText(formCopy.loadError)).toBeVisible();
    expect(screen.getByText("trace-form")).toBeVisible();
    await user.click(screen.getByRole("button", { name: copy.common.retry }));
    expect(await screen.findByLabelText(formCopy.version)).toBeVisible();
  });
});

async function confirmEdit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole("button", { name: copy.common.save }),
  );
  await user.click(
    await screen.findByRole("button", { name: formCopy.changesConfirm }),
  );
}

function completeView() {
  const view = makeCatalogView();
  return makeCatalogView({
    latest_version: {
      ...view.latest_version,
      sql_text: "CREATE VIEW ROADS_VIEW AS SELECT 1",
      geometry_field_key: "geom",
      table_ids: ["CTB-TEST-1", "CTB-GONE"],
      fields: [
        { field_key: "entity_id", sort_order: 0 },
        { field_key: "removed", sort_order: 1 },
        { field_key: "last_update_mizpe", sort_order: 2 },
        { field_key: "geom", sort_order: 3 },
      ],
    },
  });
}

function stubSaveFailure(
  status: number,
  errors: { path: string; message: string }[],
) {
  server.use(
    http.post("/api/catalogs/:catalogId/views", () =>
      HttpResponse.json({ detail: "Failed", errors }, { status }),
    ),
  );
}
