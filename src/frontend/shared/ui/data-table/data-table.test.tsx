import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DataTable, type DataTableColumn } from "./data-table";
import { DirectionProvider } from "@/shared/ui/direction";
import { stubVirtualViewport } from "../../../../../tests/helpers/virtual-viewport";

type Row = { id: string; name: string; floors: number };

const columns: readonly DataTableColumn<Row>[] = [
  { id: "name", header: "Name", value: (row) => row.name },
  {
    id: "floors",
    header: "Floors",
    value: (row) => row.floors,
    cell: (row) => <strong>{row.floors} floors</strong>,
  },
  { id: "id", header: "Id", value: (row) => row.id, sortable: false },
];

const rows: Row[] = [
  { id: "r1", name: "Charlie", floors: 3 },
  { id: "r2", name: "Alpha", floors: 12 },
  { id: "r3", name: "Bravo", floors: 7 },
];

function renderTable(data: Row[] = rows, onRowActivate?: (row: Row) => void) {
  return render(
    <DataTable
      columns={columns}
      data={data}
      emptyMessage="Nothing here"
      getRowId={(row) => row.id}
      label="Buildings"
      onRowActivate={onRowActivate}
      searchLabel="Search buildings"
    />,
  );
}

function bodyNames() {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent);
}

beforeEach(() => {
  stubVirtualViewport();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderRtlTable() {
  render(
    <DirectionProvider dir="rtl">
      <DataTable
        columns={columns}
        data={rows}
        emptyMessage="Nothing here"
        getRowId={(row) => row.id}
        label="Buildings"
      />
    </DirectionProvider>,
  );
  const viewport = screen.getByRole("table", { name: "Buildings" });
  return {
    viewport,
    bodies: within(viewport).getAllByRole("rowgroup"),
  };
}

/** jsdom never measures, so report the size as soon as an element is observed. */
class ImmediateResizeObserver {
  private readonly onResize: () => void;
  constructor(onResize: () => void) {
    this.onResize = onResize;
  }
  observe() {
    this.onResize();
  }
  unobserve() {}
  disconnect() {}
}

describe("DataTable scrollbar side", () => {
  it("puts the scrollbar on the right in RTL while the columns fit", () => {
    vi.stubGlobal("ResizeObserver", ImmediateResizeObserver);

    const { viewport, bodies } = renderRtlTable();

    expect(viewport).toHaveAttribute("dir", "ltr");
    for (const rowgroup of bodies) {
      expect(rowgroup).toHaveAttribute("dir", "rtl");
    }
  });

  it("keeps the native RTL layout when the table scrolls sideways", () => {
    vi.restoreAllMocks();
    stubVirtualViewport(200);
    vi.stubGlobal("ResizeObserver", ImmediateResizeObserver);

    const { viewport, bodies } = renderRtlTable();

    expect(viewport).not.toHaveAttribute("dir");
    for (const rowgroup of bodies) {
      expect(rowgroup).not.toHaveAttribute("dir");
    }
  });
});

describe("DataTable", () => {
  it("exposes table semantics with row and column counts", () => {
    renderTable();

    const table = screen.getByRole("table", { name: "Buildings" });
    expect(table).toHaveAttribute("aria-rowcount", "4");
    expect(table).toHaveAttribute("aria-colcount", "3");
    expect(screen.getAllByRole("columnheader")).toHaveLength(3);
    expect(bodyNames()).toEqual(["Charlie", "Alpha", "Bravo"]);
  });

  it("renders a custom cell when a column defines one", () => {
    renderTable();

    expect(screen.getByText("12 floors").tagName).toBe("STRONG");
  });

  it("sorts ascending, then descending, by the plain column value", async () => {
    const user = userEvent.setup();
    renderTable();

    await user.click(screen.getByRole("button", { name: "Name" }));
    expect(bodyNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );

    await user.click(screen.getByRole("button", { name: "Name" }));
    expect(bodyNames()).toEqual(["Charlie", "Bravo", "Alpha"]);

    await user.click(screen.getByRole("button", { name: "Floors" }));
    expect(bodyNames()).toEqual(["Charlie", "Bravo", "Alpha"].reverse());
  });

  it("does not offer sorting for non-sortable columns", () => {
    renderTable();

    expect(
      screen.queryByRole("button", { name: "Id" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "Id" }),
    ).not.toHaveAttribute("aria-sort");
  });

  it("filters rows with the search box and reports the count", async () => {
    const user = userEvent.setup();
    renderTable();

    await user.type(
      screen.getByRole("searchbox", { name: "Search buildings" }),
      "bra",
    );

    expect(bodyNames()).toEqual(["Bravo"]);
    expect(screen.getByText(/1 \/ 3/)).toBeInTheDocument();
  });

  it("shows the empty message when nothing matches", async () => {
    const user = userEvent.setup();
    renderTable();

    await user.type(
      screen.getByRole("searchbox", { name: "Search buildings" }),
      "zzz",
    );

    expect(screen.getByText("Nothing here")).toBeInTheDocument();
  });

  it("is not interactive without an activation handler", () => {
    renderTable();

    expect(screen.queryByRole("button", { name: "Charlie" })).toBeNull();
    expect(screen.getAllByRole("row")[1]).not.toHaveAttribute("aria-selected");
  });

  it("activates the clicked row", async () => {
    const user = userEvent.setup();
    const onRowActivate = vi.fn();
    renderTable(rows, onRowActivate);

    await user.click(screen.getByText("Alpha"));

    expect(onRowActivate).toHaveBeenCalledExactlyOnceWith(rows[1]);
  });

  it("activates the row from its first-cell button with Enter and Space but not other keys", async () => {
    const user = userEvent.setup();
    const onRowActivate = vi.fn();
    renderTable(rows, onRowActivate);

    screen.getByRole("button", { name: "Charlie" }).focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    await user.keyboard("a");

    expect(onRowActivate).toHaveBeenCalledTimes(2);
    expect(onRowActivate).toHaveBeenCalledWith(rows[0]);
  });
  it("marks the selected row", () => {
    render(
      <DataTable
        columns={columns}
        data={rows}
        emptyMessage="Nothing here"
        getRowId={(row) => row.id}
        label="Buildings"
        onRowActivate={() => undefined}
        selectedRowId="r2"
      />,
    );

    const [, first, second] = screen.getAllByRole("row");
    expect(first).toHaveAttribute("aria-selected", "false");
    expect(second).toHaveAttribute("aria-selected", "true");
  });

  it("windows the rows instead of rendering all of them", () => {
    vi.restoreAllMocks();
    stubVirtualViewport(1600, 112);
    const many = Array.from({ length: 200 }, (_, index) => ({
      id: `r${index}`,
      name: `Name ${index}`,
      floors: index,
    }));
    renderTable(many);

    const rendered = screen.getAllByRole("row").length;
    expect(rendered).toBeGreaterThan(1);
    expect(rendered).toBeLessThan(40);
  });
});
