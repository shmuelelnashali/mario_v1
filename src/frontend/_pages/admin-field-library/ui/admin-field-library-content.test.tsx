import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminFieldLibraryContent } from "./admin-field-library-content";
import { copy } from "@/shared/copy";
import { stubVirtualViewport } from "../../../../../tests/helpers/virtual-viewport";
import { server } from "../../../../../tests/msw/server";

const navigation = vi.hoisted(() => {
  let params = new URLSearchParams();
  const listeners = new Set<() => void>();

  return {
    pathname: "/admin/field-library",
    replace: vi.fn((url: string) => {
      const query = url.includes("?") ? (url.split("?")[1] ?? "") : "";
      params = new URLSearchParams(query);
      listeners.forEach((listener) => listener());
    }),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      return params;
    },
    setSearchParams(next: URLSearchParams) {
      params = next;
      listeners.forEach((listener) => listener());
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navigation.replace }),
  usePathname: () => navigation.pathname,
  useSearchParams: () =>
    useSyncExternalStore(
      (onStoreChange) => navigation.subscribe(onStoreChange),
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

function renderContent() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminFieldLibraryContent />
    </QueryClientProvider>,
  );
}

describe("AdminFieldLibraryContent", () => {
  it("defaults approvers to the pending queue and lists key/label/status only", async () => {
    renderContent();

    const table = await screen.findByRole("table", {
      name: copy.standard.library.tableLabel,
    });
    const rows = within(table).getAllByRole("row").slice(1);

    expect(rows).toHaveLength(1);
    const first = within(rows[0] as HTMLElement);
    expect(first.getByText("Building floors")).toBeInTheDocument();
    expect(first.getByText("building_floors")).toBeInTheDocument();
    expect(
      first.getByText(copy.standard.fieldStatus.proposed),
    ).toBeInTheDocument();
    expect(within(table).getAllByRole("columnheader")).toHaveLength(3);
    expect(
      screen.getByDisplayValue(copy.standard.fieldStatus.pendingQueue),
    ).toBeInTheDocument();
  });

  it("syncs the selected field into ?field=", async () => {
    const user = userEvent.setup();
    renderContent();

    await user.click(await screen.findByText("Building floors"));

    expect(navigation.replace).toHaveBeenCalledWith(
      "/admin/field-library?field=FLD-TEST-2",
      { scroll: false },
    );
    expect(
      await screen.findByRole("region", { name: "Building floors" }),
    ).toBeInTheDocument();
  });

  it("keeps an approved deep link card open while the pending filter hides the row", async () => {
    navigation.setSearchParams(new URLSearchParams("field=FLD-TEST-1"));
    renderContent();

    expect(
      await screen.findByRole("region", { name: "Road name" }),
    ).toBeInTheDocument();
    const table = screen.getByRole("table", {
      name: copy.standard.library.tableLabel,
    });
    expect(within(table).queryByText("Road name")).not.toBeInTheDocument();
    expect(within(table).getByText("Building floors")).toBeInTheDocument();
  });

  it("opens the card with notes and rejection without data_type", async () => {
    const user = userEvent.setup();
    renderContent();

    await user.selectOptions(
      await screen.findByLabelText(copy.standard.library.filterStatus),
      "rejected",
    );
    await user.click(await screen.findByText("Notes"));

    const card = await screen.findByRole("region", { name: "Notes" });
    expect(
      within(card).getByText(copy.standard.fieldStatus.rejected),
    ).toBeInTheDocument();
    expect(
      within(card).getByText("Too vague to be useful"),
    ).toBeInTheDocument();
    expect(within(card).queryByText(/data_type/i)).toBeNull();
    expect(
      within(card).queryByText(copy.standard.editor.dataTypes.text),
    ).not.toBeInTheDocument();
  });

  it("shows notes on a proposed field card", async () => {
    const user = userEvent.setup();
    renderContent();

    await user.click(await screen.findByText("Building floors"));

    const card = await screen.findByRole("region", { name: "Building floors" });
    expect(within(card).getByText("For review")).toBeInTheDocument();
    expect(
      within(card).getByText(copy.standard.library.notes),
    ).toBeInTheDocument();
  });

  it("closes the card and clears ?field=", async () => {
    navigation.setSearchParams(new URLSearchParams("field=FLD-TEST-2"));
    const user = userEvent.setup();
    renderContent();

    await screen.findByRole("region", { name: "Building floors" });
    await user.click(
      screen.getByRole("button", { name: copy.standard.library.close }),
    );

    expect(navigation.replace).toHaveBeenCalledWith("/admin/field-library", {
      scroll: false,
    });
    expect(
      screen.queryByRole("region", { name: "Building floors" }),
    ).toBeNull();
  });

  it("ignores an unknown ?field= without opening details or rewriting the URL", async () => {
    navigation.setSearchParams(new URLSearchParams("field=FLD-MISSING"));
    renderContent();

    await screen.findByRole("table", {
      name: copy.standard.library.tableLabel,
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("explains when the library is empty", async () => {
    server.use(
      http.get("/api/field-definitions", () =>
        HttpResponse.json({ items: [] }),
      ),
    );
    renderContent();

    expect(
      await screen.findByText(copy.standard.library.empty),
    ).toBeInTheDocument();
  });

  it("shows an error with a retry that reloads the library", async () => {
    server.use(
      http.get(
        "/api/field-definitions",
        () =>
          HttpResponse.json(
            { type: "x", title: "Boom", status: 500, trace_id: "trace-9" },
            { status: 500 },
          ),
        { once: true },
      ),
    );
    renderContent();

    expect(
      await screen.findByText(copy.standard.library.loadError),
    ).toBeInTheDocument();
    expect(screen.getByText(/trace-9/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button"));

    expect(
      await screen.findByRole("table", {
        name: copy.standard.library.tableLabel,
      }),
    ).toBeInTheDocument();
  });
});
