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
import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CatalogFieldsContent } from "./catalog-fields-content";
import { copy } from "@/shared/copy";
import { stubVirtualViewport } from "../../../../../tests/helpers/virtual-viewport";
import { approveFieldDefinitionFixture } from "../../../../../tests/msw/handlers";
import { server } from "../../../../../tests/msw/server";
import {
  makeEditorState,
  makeNode,
  makeTableField,
  makeValue,
  standardEditorHandlers,
  type StandardEditorState,
} from "../../../../../tests/msw/standard-fixtures";

const navigation = vi.hoisted(() => {
  let params = new URLSearchParams();
  const listeners = new Set<() => void>();
  return {
    replace: vi.fn((url: string) => {
      params = new URLSearchParams(
        url.includes("?") ? (url.split("?")[1] ?? "") : "",
      );
      listeners.forEach((listener) => listener());
    }),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => params,
    setSearchParams(next: URLSearchParams) {
      params = next;
      listeners.forEach((listener) => listener());
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navigation.replace }),
  usePathname: () => "/catalogs/CAT-TEST-1/fields",
  useSearchParams: () =>
    useSyncExternalStore(
      (onChange) => navigation.subscribe(onChange),
      () => navigation.getSnapshot(),
      () => navigation.getSnapshot(),
    ),
}));

beforeEach(() => {
  stubVirtualViewport();
  navigation.setSearchParams(new URLSearchParams());
  navigation.replace.mockClear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const fieldsCopy = copy.standard.fields;
const editorCopy = copy.standard.editor;

// FLD-TEST-1 "road_name" (approved) and FLD-TEST-3 come from the global library fixture.
const identity = makeTableField({
  id: "TFD-ID",
  field_definition_id: "FLD-SYS",
  physical_name: "road_id",
  data_type: "guid",
  is_id: true,
});
const roadName = makeTableField({
  id: "TFD-NAME",
  field_definition_id: "FLD-TEST-1",
  physical_name: "road_name",
  data_type: "text",
  type_params: { max_length: 50 },
  sort_order: 1,
});

function draftState(overrides: Partial<StandardEditorState> = {}) {
  return makeEditorState({
    fields: [identity, roadName],
    ...overrides,
  });
}

function renderContent(state: StandardEditorState) {
  server.use(...standardEditorHandlers(state));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CatalogFieldsContent catalogId="CAT-TEST-1" />
    </QueryClientProvider>,
  );
}

async function fieldsTable() {
  return screen.findByRole("table", { name: fieldsCopy.tableLabel });
}

describe("CatalogFieldsContent", () => {
  it("lists the table's fields with type, identity first, and offers add", async () => {
    renderContent(draftState());

    const table = await fieldsTable();
    const rows = within(table).getAllByRole("row").slice(1);
    expect(
      within(rows[0] as HTMLElement).getByText(fieldsCopy.identityBadge),
    ).toBeInTheDocument();
    expect(
      within(rows[1] as HTMLElement).getByText("text (50)"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: editorCopy.add.action }),
    ).toBeInTheDocument();
  });

  it("explains when the catalog has no tables", async () => {
    server.use(
      http.get("/api/catalogs/:catalogId/tables", () =>
        HttpResponse.json({ items: [] }),
      ),
    );
    renderContent(draftState());
    expect(await screen.findByText(fieldsCopy.noTables)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: fieldsCopy.goToTables }),
    ).toHaveAttribute("href", "/catalogs/CAT-TEST-1/tables");
  });

  it("keeps the selected table and field in the URL", async () => {
    const user = userEvent.setup();
    renderContent(draftState());
    await fieldsTable();

    await user.selectOptions(
      screen.getByLabelText(fieldsCopy.selectTable),
      "Buildings",
    );
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/catalogs/CAT-TEST-1/fields?table=CTB-TEST-2",
      { scroll: false },
    );
  });

  it("adds a library field with a type and params to the table", async () => {
    approveFieldDefinitionFixture("FLD-TEST-2");
    const state = draftState();
    const user = userEvent.setup();
    renderContent(state);
    await fieldsTable();

    await user.click(
      screen.getByRole("button", { name: editorCopy.add.action }),
    );
    const dialog = await screen.findByRole("dialog");
    // road_name is already in the table: listed but disabled.
    expect(
      await within(dialog).findByRole("button", { name: /road_name/ }),
    ).toBeDisabled();
    await user.click(
      within(dialog).getByRole("button", { name: /building_floors/ }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: editorCopy.add.next }),
    );
    await user.selectOptions(
      within(dialog).getByLabelText(editorCopy.form.dataType),
      editorCopy.dataTypes.short,
    );
    await user.type(
      await within(dialog).findByLabelText(editorCopy.typeParams.max),
      "9",
    );
    await user.click(
      within(dialog).getByRole("button", { name: editorCopy.add.submit }),
    );

    await waitFor(() => {
      expect(state.fields.at(-1)).toMatchObject({
        field_definition_id: "FLD-TEST-2",
        catalog_table_id: "CTB-TEST-1",
        data_type: "short",
        type_params: { max: 9 },
        sort_order: 2,
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("lists a field that is not approved yet but does not let it be picked", async () => {
    const user = userEvent.setup();
    renderContent(draftState());
    await fieldsTable();

    await user.click(
      screen.getByRole("button", { name: editorCopy.add.action }),
    );
    const dialog = await screen.findByRole("dialog");

    expect(
      await within(dialog).findByRole("button", { name: /building_floors/ }),
    ).toBeDisabled();
    expect(
      within(dialog).getByText(editorCopy.add.pendingApproval),
    ).toBeInTheDocument();
  });

  it("shows the duplicate-field message when the server says it is already in the table", async () => {
    approveFieldDefinitionFixture("FLD-TEST-2");
    const user = userEvent.setup();
    renderContent(draftState());
    await fieldsTable();
    server.use(
      http.post("/api/catalogs/:catalogId/fields", () =>
        HttpResponse.json(
          {
            title: "Conflict",
            status: 409,
            errors: [{ path: "field_definition_id", message: "dup" }],
          },
          { status: 409 },
        ),
      ),
    );

    await user.click(
      screen.getByRole("button", { name: editorCopy.add.action }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      await within(dialog).findByRole("button", { name: /building_floors/ }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: editorCopy.add.next }),
    );
    await user.click(
      await within(dialog).findByRole("button", {
        name: editorCopy.add.submit,
      }),
    );

    expect(
      await within(dialog).findByText(editorCopy.add.alreadyInTable),
    ).toBeInTheDocument();
  });

  it("opens a field's card read-only without edit permission", async () => {
    server.use(
      http.get("/api/auth/me", () =>
        HttpResponse.json({
          id: "USR-TEST-2",
          email: "viewer@example.com",
          display_name: "Viewer",
          is_super_admin: false,
          global_permissions: [],
          memberships: [],
        }),
      ),
    );
    const user = userEvent.setup();
    renderContent(draftState());
    const table = await fieldsTable();

    await user.click(within(table).getByText("Road name"));
    const card = await screen.findByRole("region", { name: "Road name" });
    expect(
      within(card).getByText(editorCopy.card.readOnly),
    ).toBeInTheDocument();
    expect(
      within(card).queryByRole("button", { name: editorCopy.card.save }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editorCopy.add.action }),
    ).not.toBeInTheDocument();
  });

  it("changes a field's type after confirmation and lists codes that no longer fit", async () => {
    const state = draftState();
    const user = userEvent.setup();
    renderContent(state);
    const table = await fieldsTable();
    await user.click(within(table).getByText("Road name"));
    const card = await screen.findByRole("region", { name: "Road name" });

    await user.click(
      within(card).getByRole("tab", { name: editorCopy.card.tabs.type }),
    );
    await user.selectOptions(
      within(card).getByRole("combobox", { name: editorCopy.form.dataType }),
      editorCopy.dataTypes.short,
    );
    server.use(
      http.patch("/api/catalogs/:catalogId/fields/:fieldId", () =>
        HttpResponse.json(
          {
            title: "Unprocessable Entity",
            status: 422,
            errors: [
              { path: "data_type", message: "Invalid code: A1" },
              { path: "data_type", message: "Invalid code: B2" },
            ],
          },
          { status: 422 },
        ),
      ),
    );
    await user.click(
      within(card).getByRole("button", { name: editorCopy.typeChange.action }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", {
        name: editorCopy.typeChange.confirm,
      }),
    );

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("A1");
    expect(alert).toHaveTextContent("B2");
    expect(state.fields.find((f) => f.id === "TFD-NAME")?.data_type).toBe(
      "text",
    );
  });

  it("explains which rule links block a type change", async () => {
    const user = userEvent.setup();
    renderContent(draftState());
    const table = await fieldsTable();
    await user.click(within(table).getByText("Road name"));
    const card = await screen.findByRole("region", { name: "Road name" });
    await user.click(
      within(card).getByRole("tab", { name: editorCopy.card.tabs.type }),
    );
    await user.selectOptions(
      within(card).getByRole("combobox", { name: editorCopy.form.dataType }),
      editorCopy.dataTypes.short,
    );
    server.use(
      http.patch("/api/catalogs/:catalogId/fields/:fieldId", () =>
        HttpResponse.json(
          {
            title: "Unprocessable Entity",
            status: 422,
            errors: [{ path: "field_rules.FRL-1", message: "x" }],
          },
          { status: 422 },
        ),
      ),
    );
    await user.click(
      within(card).getByRole("button", { name: editorCopy.typeChange.action }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", {
        name: editorCopy.typeChange.confirm,
      }),
    );

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent(editorCopy.typeChange.incompatibleLinks);
    expect(alert).toHaveTextContent(
      editorCopy.typeChange.linkKinds.field_rules,
    );
  });

  it("saves a type change when the server accepts it", async () => {
    const state = draftState();
    const user = userEvent.setup();
    renderContent(state);
    const table = await fieldsTable();
    await user.click(within(table).getByText("Road name"));
    const card = await screen.findByRole("region", { name: "Road name" });

    await user.click(
      within(card).getByRole("tab", { name: editorCopy.card.tabs.type }),
    );
    await user.selectOptions(
      within(card).getByRole("combobox", { name: editorCopy.form.dataType }),
      editorCopy.dataTypes.long,
    );
    await user.click(
      within(card).getByRole("button", { name: editorCopy.typeChange.action }),
    );
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: editorCopy.typeChange.confirm,
      }),
    );

    await waitFor(() => {
      expect(state.fields.find((f) => f.id === "TFD-NAME")?.data_type).toBe(
        "long",
      );
    });
  });

  it("blocks removing a field that other fields depend on and removes a leaf", async () => {
    const parent = makeTableField({
      id: "TFD-P",
      field_definition_id: "FLD-TEST-3",
      physical_name: "notes",
      fill_mode: "options",
      sort_order: 2,
    });
    const child = makeTableField({
      id: "TFD-C",
      field_definition_id: "FLD-TEST-2",
      physical_name: "floors",
      fill_mode: "options",
      parent_field_id: "TFD-P",
      sort_order: 3,
    });
    const state = draftState({ fields: [identity, roadName, parent, child] });
    const user = userEvent.setup();
    renderContent(state);
    const table = await fieldsTable();

    await user.click(
      within(table).getByText("Notes", { selector: "span.font-medium" }),
    );
    let card = await screen.findByRole("region", { name: "Notes" });
    await user.click(
      within(card).getByRole("button", { name: editorCopy.card.remove }),
    );
    expect(
      await screen.findByText(new RegExp(editorCopy.card.removeBlocked)),
    ).toBeInTheDocument();
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: editorCopy.card.removeBlockedAck,
      }),
    );

    await user.click(
      within(table).getByText("Building floors", {
        selector: "span.font-medium",
      }),
    );
    card = await screen.findByRole("region", { name: "Building floors" });
    await user.click(
      within(card).getByRole("button", { name: editorCopy.card.remove }),
    );
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: editorCopy.card.remove,
      }),
    );
    await waitFor(() => {
      expect(state.fields.some((f) => f.id === "TFD-C")).toBe(false);
    });
  });

  it("edits values and the hierarchy: duplicate code is reported, a node is added and previewed", async () => {
    const category = makeTableField({
      id: "TFD-CAT",
      field_definition_id: "FLD-TEST-3",
      physical_name: "notes",
      fill_mode: "options",
      sort_order: 2,
    });
    const state = draftState({
      fields: [identity, roadName, category],
      values: [
        makeValue({
          id: "V-A",
          code: "A",
          label_he: "Alpha",
          table_field_id: "TFD-CAT",
        }),
        makeValue({
          id: "V-B",
          code: "B",
          label_he: "Beta",
          table_field_id: "TFD-CAT",
        }),
      ],
      nodes: [
        makeNode({ id: "N-A", value_id: "V-A", table_field_id: "TFD-CAT" }),
      ],
    });
    const user = userEvent.setup();
    renderContent(state);
    const table = await fieldsTable();
    await user.click(
      within(table).getByText("Notes", { selector: "span.font-medium" }),
    );
    const card = await screen.findByRole("region", { name: "Notes" });
    await user.click(
      within(card).getByRole("tab", { name: editorCopy.card.tabs.values }),
    );

    // Duplicate code → message from copy on the code field.
    const valuesSection = await within(card).findByRole("region", {
      name: editorCopy.values.title,
    });
    await user.type(
      within(valuesSection).getByLabelText(editorCopy.values.code),
      "A",
    );
    await user.type(
      within(valuesSection).getByLabelText(editorCopy.values.label),
      "Again",
    );
    await user.click(
      within(valuesSection).getByRole("button", {
        name: editorCopy.values.add,
      }),
    );
    expect(
      await within(valuesSection).findByText(editorCopy.errors.conflict),
    ).toBeInTheDocument();

    // Add "Beta" to the tree and see it in the preview.
    const tree = within(card).getByRole("region", {
      name: editorCopy.tree.title,
    });
    await user.selectOptions(
      within(tree).getByLabelText(new RegExp(editorCopy.tree.pickValue)),
      "Beta",
    );
    await user.click(
      within(tree).getByRole("button", { name: editorCopy.tree.addNode }),
    );
    await waitFor(() => {
      expect(state.nodes.some((node) => node.value_id === "V-B")).toBe(true);
    });
    const preview = within(card).getByRole("region", {
      name: editorCopy.preview.title,
    });
    await waitFor(() => {
      expect(
        within(preview).getByRole("option", { name: "Beta" }),
      ).toBeInTheDocument();
    });
  });

  it("moves a field up with the arrows and swaps only the two sort orders", async () => {
    const second = makeTableField({
      id: "TFD-2",
      field_definition_id: "FLD-TEST-2",
      physical_name: "floors",
      sort_order: 2,
    });
    const state = draftState({ fields: [identity, roadName, second] });
    const user = userEvent.setup();
    renderContent(state);
    const table = await fieldsTable();

    await user.click(
      within(table).getByText("Building floors", {
        selector: "span.font-medium",
      }),
    );
    const card = await screen.findByRole("region", { name: "Building floors" });
    expect(
      within(card).getByRole("button", { name: editorCopy.card.moveDown }),
    ).toBeDisabled();
    await user.click(
      within(card).getByRole("button", { name: editorCopy.card.moveUp }),
    );

    await waitFor(() => {
      expect(state.fields.find((f) => f.id === "TFD-2")?.sort_order).toBe(1);
    });
    expect(state.fields.find((f) => f.id === "TFD-NAME")?.sort_order).toBe(2);
    expect(state.fields.find((f) => f.id === "TFD-ID")?.sort_order).toBe(0);
  });

  it("saves fill mode, parent and physical name of a field", async () => {
    const parent = makeTableField({
      id: "TFD-P",
      field_definition_id: "FLD-TEST-3",
      physical_name: "notes",
      fill_mode: "options",
      sort_order: 2,
    });
    const child = makeTableField({
      id: "TFD-C",
      field_definition_id: "FLD-TEST-2",
      physical_name: "floors",
      sort_order: 3,
    });
    const state = draftState({ fields: [identity, roadName, parent, child] });
    const user = userEvent.setup();
    renderContent(state);
    const table = await fieldsTable();

    await user.click(
      within(table).getByText("Building floors", {
        selector: "span.font-medium",
      }),
    );
    const card = await screen.findByRole("region", { name: "Building floors" });
    // A manual field cannot have a parent until it is an options field.
    expect(
      within(card).getByRole("combobox", { name: editorCopy.form.parent }),
    ).toBeDisabled();
    await user.selectOptions(
      within(card).getByRole("combobox", { name: editorCopy.form.fillMode }),
      copy.standard.fields.fillModes.options,
    );
    await user.selectOptions(
      within(card).getByRole("combobox", { name: editorCopy.form.parent }),
      "Notes",
    );
    const physical = within(card).getByRole("textbox", {
      name: editorCopy.form.physicalName,
    });
    await user.clear(physical);
    await user.type(physical, "floors_x");
    await user.click(
      within(card).getByRole("button", { name: editorCopy.card.save }),
    );

    await waitFor(() => {
      expect(state.fields.find((f) => f.id === "TFD-C")).toMatchObject({
        fill_mode: "options",
        parent_field_id: "TFD-P",
        physical_name: "floors_x",
      });
    });
  });

  it("locks the fill mode of a field that is part of a hierarchy chain", async () => {
    const parent = makeTableField({
      id: "TFD-P",
      field_definition_id: "FLD-TEST-3",
      physical_name: "notes",
      fill_mode: "options",
      sort_order: 2,
    });
    const child = makeTableField({
      id: "TFD-C",
      field_definition_id: "FLD-TEST-2",
      physical_name: "floors",
      fill_mode: "options",
      parent_field_id: "TFD-P",
      sort_order: 3,
    });
    const user = userEvent.setup();
    renderContent(draftState({ fields: [identity, roadName, parent, child] }));
    const table = await fieldsTable();

    await user.click(
      within(table).getByText("Notes", { selector: "span.font-medium" }),
    );
    const card = await screen.findByRole("region", { name: "Notes" });
    expect(
      within(card).getByRole("combobox", { name: editorCopy.form.fillMode }),
    ).toBeDisabled();
    expect(
      within(card).getByText(editorCopy.card.fillModeLocked),
    ).toBeInTheDocument();
    // The parent's candidates never include its own descendant.
    expect(
      within(
        within(card).getByRole("combobox", { name: editorCopy.form.parent }),
      ).queryByRole("option", { name: "Building floors" }),
    ).not.toBeInTheDocument();
  });

  it("edits, retires and deletes a value", async () => {
    const category = makeTableField({
      id: "TFD-CAT",
      field_definition_id: "FLD-TEST-3",
      physical_name: "notes",
      fill_mode: "options",
      sort_order: 2,
    });
    const state = draftState({
      fields: [identity, roadName, category],
      values: [
        makeValue({
          id: "V-A",
          code: "A",
          label_he: "Alpha",
          table_field_id: "TFD-CAT",
        }),
        makeValue({
          id: "V-B",
          code: "B",
          label_he: "Beta",
          table_field_id: "TFD-CAT",
        }),
      ],
    });
    const user = userEvent.setup();
    renderContent(state);
    const table = await fieldsTable();
    await user.click(
      within(table).getByText("Notes", { selector: "span.font-medium" }),
    );
    const card = await screen.findByRole("region", { name: "Notes" });
    await user.click(
      within(card).getByRole("tab", { name: editorCopy.card.tabs.values }),
    );
    const values = await within(card).findByRole("region", {
      name: editorCopy.values.title,
    });

    // Edit "Alpha" inline.
    const alphaRow = (await within(values).findByText("Alpha")).closest(
      "li",
    ) as HTMLElement;
    await user.click(
      within(alphaRow).getByRole("button", { name: editorCopy.values.edit }),
    );
    const label = within(values).getAllByLabelText(
      editorCopy.values.label,
    )[0] as HTMLElement;
    await user.clear(label);
    await user.type(label, "Alpha 2");
    await user.click(
      within(values).getByRole("button", { name: editorCopy.values.save }),
    );
    await waitFor(() => {
      expect(state.values.find((v) => v.id === "V-A")?.label_he).toBe(
        "Alpha 2",
      );
    });

    // Retire "Beta".
    const betaRow = (await within(values).findByText("Beta")).closest(
      "li",
    ) as HTMLElement;
    await user.click(
      within(betaRow).getByRole("button", { name: editorCopy.values.retire }),
    );
    await waitFor(() => {
      expect(state.values.find((v) => v.id === "V-B")?.status).toBe("retired");
    });

    // Delete "Beta" after confirmation.
    await user.click(
      within(
        (await within(values).findByText("Beta")).closest("li") as HTMLElement,
      ).getByRole("button", { name: editorCopy.values.remove }),
    );
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: editorCopy.values.remove,
      }),
    );
    await waitFor(() => {
      expect(state.values.some((v) => v.id === "V-B")).toBe(false);
    });
  });

  it("shows a stale-row message instead of overwriting when the server row moved on", async () => {
    const state = draftState();
    const user = userEvent.setup();
    renderContent(state);
    const table = await fieldsTable();
    await user.click(
      within(table).getByText("Road name", { selector: "span.font-medium" }),
    );
    const card = await screen.findByRole("region", { name: "Road name" });

    // Someone else saved the field first.
    const stored = state.fields.find((f) => f.id === "TFD-NAME");
    if (stored) stored.row_version = 7;
    const physical = within(card).getByRole("textbox", {
      name: editorCopy.form.physicalName,
    });
    await user.clear(physical);
    await user.type(physical, "renamed_col");
    await user.click(
      within(card).getByRole("button", { name: editorCopy.card.save }),
    );

    expect(
      await within(card).findByText(editorCopy.errors.stale),
    ).toBeInTheDocument();
    expect(state.fields.find((f) => f.id === "TFD-NAME")?.physical_name).toBe(
      "road_name",
    );
  });
});
