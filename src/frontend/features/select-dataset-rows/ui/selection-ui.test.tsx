import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ICellRendererParams, IHeaderParams } from "ag-grid-community";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DatasetRow } from "@/entities/dataset";
import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";

import { withSelectionColumn } from "../lib/selection-column";
import { createSelectionStore } from "../model/selection-store";
import type { SelectionStore, SelectionView } from "../model/selection-store";
import { SelectCell } from "./select-cell";
import { SelectHeader } from "./select-header";
import type { SelectionGridContext } from "./select-header";
import { SelectionPill } from "./selection-pill";

const MARIO_ID = "6f1c2b0e-4d6a-4b8e-9c3f-2a7d5e8b1c40";
const text = copy.processing.selection;

// Vitest runs without globals here, so Testing Library cannot register its
// own cleanup: without this, each test would see every earlier one's DOM.
afterEach(() => {
  cleanup();
});

function storeWith(view: Partial<SelectionView>) {
  const store = createSelectionStore();
  const actions = { toggleAll: vi.fn(), toggleRow: vi.fn(), clear: vi.fn() };
  store.set({ ...store.getSnapshot(), actions, ...view });
  return { store, actions };
}

function renderHeader(store: SelectionStore) {
  const params = {
    context: { selection: store },
  } as unknown as IHeaderParams<unknown, SelectionGridContext>;
  // Radix tooltips need their provider, which the app mounts at its root.
  return render(<SelectHeader {...params} />, { wrapper: TooltipProvider });
}

function renderCell(store: SelectionStore, data: DatasetRow | undefined) {
  const params = {
    data,
    context: { selection: store },
  } as unknown as ICellRendererParams<
    DatasetRow,
    unknown,
    SelectionGridContext
  >;
  return render(<SelectCell {...params} />);
}

describe("SelectHeader", () => {
  it("offers to select every matching row when nothing is selected", () => {
    const { store, actions } = storeWith({
      summary: { selected: 0, selectedMatching: 0, matching: 20 },
    });
    renderHeader(store);
    const box = screen.getByRole<HTMLInputElement>("checkbox");

    expect(box.checked).toBe(false);
    expect(box.indeterminate).toBe(false);
    expect(box).toHaveAccessibleName(text.selectAllMatching);

    fireEvent.click(box);
    expect(actions.toggleAll).toHaveBeenCalledTimes(1);
  });

  it("shows a dash with the counts when part of the filter is selected", () => {
    const { store } = storeWith({
      headerState: "some",
      summary: { selected: 7, selectedMatching: 5, matching: 20 },
    });
    renderHeader(store);
    const box = screen.getByRole<HTMLInputElement>("checkbox");

    expect(box.indeterminate).toBe(true);
    expect(box.getAttribute("aria-label")).toContain("5");
    expect(box.getAttribute("aria-label")).toContain("20");
  });

  it("is ticked when the whole filter is selected", () => {
    const { store } = storeWith({
      headerState: "all",
      summary: { selected: 20, selectedMatching: 20, matching: 20 },
    });
    renderHeader(store);

    expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(true);
    expect(screen.getByRole("checkbox")).toHaveAccessibleName(text.allSelected);
  });

  it("is disabled when nothing matches the filter", () => {
    const { store } = storeWith({
      summary: { selected: 3, selectedMatching: 0, matching: 0 },
    });
    renderHeader(store);

    expect(screen.getByRole("checkbox")).toBeDisabled();
    expect(screen.getByRole("checkbox")).toHaveAccessibleName(
      text.nothingMatching,
    );
  });
});

const ROW_ID = "WRK-1";

function row(isSelected: boolean) {
  return {
    row_id: ROW_ID,
    mario_id: MARIO_ID,
    mario_cursor: `${MARIO_ID}:0`,
    mario_selected: isSelected,
  };
}

describe("SelectCell", () => {
  it("shows the server's flag and toggles that row", () => {
    const { store, actions } = storeWith({});
    renderCell(store, row(true));
    const box = screen.getByRole<HTMLInputElement>("checkbox");

    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(actions.toggleRow).toHaveBeenCalledWith(ROW_ID, false);
  });

  it("stays usable while writes are in flight (they are queued)", () => {
    const { store } = storeWith({});
    renderCell(store, row(false));

    expect(screen.getByRole("checkbox")).toBeEnabled();
  });

  it("renders nothing for a row that has not loaded", () => {
    const { store } = storeWith({});
    const { container } = renderCell(store, undefined);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("SelectionPill", () => {
  it("is hidden while nothing is selected", () => {
    const { store } = storeWith({
      summary: { selected: 0, selectedMatching: 0, matching: 5 },
    });
    const { container } = render(<SelectionPill selection={store} />, {
      wrapper: TooltipProvider,
    });

    expect(container).toBeEmptyDOMElement();
  });

  it("shows the whole selection and clears it", () => {
    const { store, actions } = storeWith({
      summary: { selected: 1234, selectedMatching: 0, matching: 5 },
    });
    render(<SelectionPill selection={store} />, {
      wrapper: TooltipProvider,
    });

    expect(screen.getByText(/1,234/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: text.clearAll }));
    expect(actions.clear).toHaveBeenCalledTimes(1);
  });

  it("shows a failed write instead of the count", () => {
    const { store } = storeWith({ error: text.updateFailed });
    render(<SelectionPill selection={store} />, {
      wrapper: TooltipProvider,
    });

    expect(screen.getByRole("alert")).toHaveTextContent(text.updateFailed);
  });

  it("follows the store as it changes", () => {
    const { store } = storeWith({});
    render(<SelectionPill selection={store} />, {
      wrapper: TooltipProvider,
    });

    act(() => {
      store.set({
        ...store.getSnapshot(),
        summary: { selected: 2, selectedMatching: 2, matching: 2 },
      });
    });

    expect(screen.getByText(/2/)).toBeInTheDocument();
  });
});

describe("withSelectionColumn", () => {
  it("puts the selection column before the table's own", () => {
    const columns = withSelectionColumn([{ field: "name" }]);

    expect(columns.map((column) => column.colId ?? column.field)).toEqual([
      "mario_selected",
      "name",
    ]);
  });
});
