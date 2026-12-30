import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { ViewQueryForm } from "./view-query-form";
import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { makeCatalogView } from "../../../../../tests/msw/rules-fixtures";
import {
  makeViewDefinition,
  makeViewField,
  makeViewTable,
} from "../../../../../tests/msw/view-source-fixtures";

const formCopy = copy.catalogs.views.form;
const KEYS = ["entity_id", "last_update_mizpe", "geom"];
const TABLES = [
  makeViewTable("A"),
  makeViewTable("B"),
  makeViewTable("C"),
  makeViewTable("OLD", { is_active: false }),
];

function renderForm(
  props: Partial<React.ComponentProps<typeof ViewQueryForm>> = {},
) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ViewQueryForm
        catalogId="CAT-TEST-1"
        definitions={KEYS.map(makeViewDefinition)}
        existingNames={[]}
        onDone={() => undefined}
        onSaved={() => undefined}
        tableFields={["A", "B", "C"].flatMap((id) =>
          KEYS.map((key) =>
            makeViewField(id, key, {
              data_type: key === "geom" ? "wkt" : "text",
            }),
          ),
        )}
        tables={TABLES}
        {...props}
      />
    </QueryClientProvider>,
    { wrapper: TooltipProvider },
  );
  return userEvent.setup();
}

function button(name: string) {
  return screen.getByRole("button", { name });
}

function rows(listName: string) {
  return within(screen.getByRole("list", { name: listName }))
    .queryAllByRole("listitem")
    .map((row) => row.textContent ?? "");
}

function search(panel: string) {
  return screen.getByLabelText(`${formCopy.searchFields} — ${panel}`);
}

afterEach(() => {
  cleanup();
});

describe("ViewQueryForm", () => {
  it("shows layers in the order they were chosen and keeps focus nearby", async () => {
    const user = renderForm();
    expect(screen.queryByText("Table OLD")).not.toBeInTheDocument();

    await user.click(button("Table B"));
    expect(button("Table C")).toHaveFocus();
    await user.click(screen.getByLabelText(formCopy.selectAllTables));
    expect(rows(formCopy.selectedTables)).toEqual([
      `Table B${formCopy.removeTable}`,
      `Table A${formCopy.removeTable}`,
      `Table C${formCopy.removeTable}`,
    ]);

    await user.click(button(`${formCopy.removeTable}: Table C`));
    expect(button(`${formCopy.removeTable}: Table A`)).toHaveFocus();
    await user.click(button(`${formCopy.removeTable}: Table A`));
    await user.click(button(`${formCopy.removeTable}: Table B`));
    expect(screen.getByLabelText(formCopy.selectAllTables)).toHaveFocus();

    await user.click(screen.getByLabelText(formCopy.selectAllTables));
    await user.click(screen.getByLabelText(formCopy.selectAllTables));
    expect(rows(formCopy.selectedTables)).toEqual([]);
  });

  it("explains when the catalog has no active layers", () => {
    renderForm({ tables: [] });
    expect(screen.getByText(formCopy.noTables)).toBeVisible();
  });

  it("adds and removes every field regardless of the search", async () => {
    const user = renderForm();
    await user.click(button("Table A"));
    await user.type(search(formCopy.availableFields), "geom");
    await user.click(button(formCopy.addAllFields));
    expect(rows(formCopy.selectedFields)).toHaveLength(3);
    expect(search(formCopy.availableFields)).toHaveFocus();

    await user.type(search(formCopy.selectedFields), "geom");
    await user.click(button(formCopy.removeAllFields));
    expect(rows(formCopy.selectedFields)).toEqual([]);
    expect(search(formCopy.selectedFields)).toHaveFocus();
  });

  it("keeps keyboard focus while adding, moving, and removing fields", async () => {
    const user = renderForm();
    await user.click(button("Table A"));
    const add = (key: string) =>
      button(`${formCopy.addField}: Label ${key} (${key})`);
    await user.click(add("entity_id"));
    expect(add("last_update_mizpe")).toHaveFocus();
    await user.click(add("last_update_mizpe"));
    await user.click(add("geom"));
    expect(search(formCopy.availableFields)).toHaveFocus();

    const up = (key: string) => button(`${formCopy.moveUp}: Label ${key}`);
    const down = (key: string) => button(`${formCopy.moveDown}: Label ${key}`);
    await user.click(up("geom"));
    expect(up("geom")).toHaveFocus();
    await user.click(up("geom"));
    expect(down("geom")).toHaveFocus();
    await user.click(down("geom"));
    expect(down("geom")).toHaveFocus();
    await user.click(down("geom"));
    expect(up("geom")).toHaveFocus();

    await user.click(button(`${formCopy.removeField}: Label geom`));
    expect(
      button(`${formCopy.removeField}: Label last_update_mizpe`),
    ).toHaveFocus();
  });

  it("shows a tooltip for the selected field actions", async () => {
    const user = renderForm();
    await user.click(button("Table A"));
    await user.click(button(formCopy.addAllFields));

    await user.hover(button(`${formCopy.removeField}: Label geom`));
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      formCopy.removeField,
    );
  });

  it("reorders fields by dragging", async () => {
    const user = renderForm();
    await user.click(button("Table A"));
    await user.click(button(formCopy.addAllFields));
    const row = (key: string) =>
      screen.getByRole("listitem", {
        name: `${formCopy.dragField}: Label ${key}`,
      });
    let stored = "";
    const dataTransfer = {
      setData: (_type: string, value: string) => {
        stored = value;
      },
      getData: () => stored,
    };
    fireEvent.dragStart(row("entity_id"), { dataTransfer });
    fireEvent.dragOver(row("geom"), { dataTransfer });
    fireEvent.drop(row("geom"), { dataTransfer });
    expect(rows(formCopy.selectedFields)[2]).toContain("entity_id");
  });

  it("names an archived layer in the change review", async () => {
    const base = makeCatalogView();
    const user = renderForm({
      view: {
        ...base,
        latest_version: {
          ...base.latest_version,
          table_ids: ["A", "OLD"],
          fields: KEYS.map((key, index) => ({
            field_key: key,
            sort_order: index,
          })),
        },
      },
    });
    await user.click(button(copy.common.save));
    expect(await screen.findByText("Table A, Table OLD")).toBeVisible();
  });
});
