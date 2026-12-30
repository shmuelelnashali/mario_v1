import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { CustomInnerHeaderProps } from "ag-grid-react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DatasetGridColumn } from "@/entities/dataset";
import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";

import { withFillHeader } from "../lib/fill-header";
import { FillColumnHeader } from "./fill-column-header";
import type { FillColumnHeaderParams } from "./fill-column-header";

const text = copy.processing.fillColumn;

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

/** AG Grid's header cell: the text slot and the grid's own buttons. */
function headerCell() {
  const cell = document.createElement("div");
  cell.tabIndex = 0;
  cell.innerHTML = `
    <span class="ag-header-cell-label"><span class="slot"></span></span>
    <span class="ag-header-cell-filter-button">filter</span>
    <span class="ag-header-cell-menu-button">menu</span>`;
  document.body.append(cell);
  const part = (selector: string) => {
    const element = cell.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(selector);
    return element;
  };
  return {
    cell,
    slot: part(".slot"),
    filterButton: part(".ag-header-cell-filter-button"),
    menuButton: part(".ag-header-cell-menu-button"),
  };
}

function renderHeader({ isMapped = false } = {}) {
  const onOpen = vi.fn();
  const parts = headerCell();
  const props = {
    displayName: "city",
    eGridHeader: parts.cell,
    isMapped,
    onOpen,
  } as unknown as CustomInnerHeaderProps & FillColumnHeaderParams;
  render(<FillColumnHeader {...props} />, {
    container: parts.slot,
    wrapper: TooltipProvider,
  });
  return { ...parts, onOpen };
}

describe("FillColumnHeader", () => {
  it("shows the column name in place of the header text", () => {
    renderHeader();
    expect(screen.getByText("city")).toBeTruthy();
  });

  it("opens the fill dialog on a left click anywhere on the header cell", () => {
    const { cell, onOpen } = renderHeader();
    fireEvent.click(cell);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("leaves the filter and menu buttons to the grid", () => {
    const { filterButton, menuButton, onOpen } = renderHeader();
    fireEvent.click(filterButton);
    fireEvent.click(menuButton);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("opens on Enter when the header cell has the keyboard focus", () => {
    const { cell, onOpen } = renderHeader();
    fireEvent.keyDown(cell, { key: "Enter" });
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("shows the standardization tooltip while hovering the header", async () => {
    const { cell } = renderHeader();
    fireEvent.pointerOver(cell);
    expect(await screen.findByRole("tooltip")).toHaveProperty(
      "textContent",
      text.headerTooltip,
    );
  });

  it("marks the name and says it can be edited when the column has a mapping", async () => {
    const { cell } = renderHeader({ isMapped: true });
    fireEvent.pointerOver(cell);
    expect(await screen.findByRole("tooltip")).toHaveProperty(
      "textContent",
      text.headerTooltipMapped,
    );
    expect(screen.getByText("city").className).toContain("text-blue-600");
  });

  it("draws the name plainly when the column has no mapping", () => {
    renderHeader();
    expect(screen.getByText("city").className).not.toContain("text-blue-600");
  });

  it("hides the tooltip over the grid's own buttons", () => {
    const { menuButton } = renderHeader();
    fireEvent.pointerOver(menuButton);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("withFillHeader", () => {
  const column = (
    id: string,
    fillMode: "raw_column" | "manual" | null,
  ): DatasetGridColumn =>
    ({
      id,
      filter_id: id,
      kind: "text",
      edit: fillMode
        ? { fill_mode: fillMode, raw_tables: [{ id: "CTB-1", name: "מבנים" }] }
        : null,
    }) as DatasetGridColumn;
  const mapping = (fieldKey: string, tableId: string) => ({
    target_table_id: tableId,
    field_key: fieldKey,
    raw_column: "kind",
    write_mode: "only_empty" as const,
    updated_at: "2026-01-01T00:00:00.000Z",
  });
  const headerParams = (def: { headerComponentParams?: unknown } | undefined) =>
    (
      def?.headerComponentParams as {
        innerHeaderComponent: unknown;
        innerHeaderComponentParams: FillColumnHeaderParams;
      }
    ).innerHeaderComponentParams;

  it("gives only the columns mapped from raw the clickable header", () => {
    const onFill = vi.fn();
    const mapped = column("city", "raw_column");
    const defs = withFillHeader([{ field: "city" }, { field: "notes" }], {
      columns: [mapped, column("notes", "manual")],
      mappings: [],
      onFill,
    });
    expect(defs[1]).toEqual({ field: "notes" });
    const params = defs[0]?.headerComponentParams as {
      innerHeaderComponent: unknown;
      innerHeaderComponentParams: FillColumnHeaderParams;
    };
    expect(params.innerHeaderComponent).toBe(FillColumnHeader);
    params.innerHeaderComponentParams.onOpen();
    expect(onFill).toHaveBeenCalledWith(mapped);
  });

  it("marks a column only by a mapping of one of its own tables", () => {
    const defs = withFillHeader([{ field: "city" }, { field: "street" }], {
      columns: [column("city", "raw_column"), column("street", "raw_column")],
      mappings: [mapping("city", "CTB-1"), mapping("street", "CTB-9")],
      onFill: vi.fn(),
    });
    expect(headerParams(defs[0]).isMapped).toBe(true);
    expect(headerParams(defs[1]).isMapped).toBe(false);
  });
});
