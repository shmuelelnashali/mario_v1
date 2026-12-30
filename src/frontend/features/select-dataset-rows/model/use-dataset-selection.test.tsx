import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import type { ViewFilter } from "@/entities/dataset";

import { server } from "../../../../../tests/msw/server";

import { useDatasetSelection } from "./use-dataset-selection";

const DATASET_ID = "DST-01JD0000000000000000000000";
const MARIO_ID = "6f1c2b0e-4d6a-4b8e-9c3f-2a7d5e8b1c40";
const AREA_ID = "ARA-01JD0000000000000000000000";
const noFilter: ViewFilter = { filterModel: {}, areaId: null };
const north = {
  city: { filterType: "text" as const, type: "equals" as const, filter: "n" },
};

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  }
  return Wrapper;
}

function summaryOf(selectedMatching: number, matching: number) {
  return {
    selected: selectedMatching,
    selected_matching: selectedMatching,
    matching,
  };
}

function renderSelection(getFilter: () => ViewFilter = () => noFilter) {
  const onSelectionChanged = vi.fn();
  const onRowToggled = vi.fn();
  const onLoadedRowsToggled = vi.fn();
  const view = renderHook(
    () =>
      useDatasetSelection({
        datasetId: DATASET_ID,
        getFilter,
        onSelectionChanged,
        onRowToggled,
        onLoadedRowsToggled,
      }),
    { wrapper: createWrapper() },
  );
  const snapshot = () => view.result.current.store.getSnapshot();
  return {
    ...view,
    snapshot,
    onSelectionChanged,
    onRowToggled,
    onLoadedRowsToggled,
  };
}

describe("useDatasetSelection", () => {
  it("publishes the summary and the header state it implies", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/selection/summary", () =>
        HttpResponse.json(summaryOf(3, 10)),
      ),
    );
    const { snapshot } = renderSelection();

    await waitFor(() => {
      expect(snapshot().summary).toEqual({
        selected: 3,
        selectedMatching: 3,
        matching: 10,
      });
    });
    expect(snapshot().headerState).toBe("some");
  });

  it("adds the filter and area on screen, read at click time, when the box is not full", async () => {
    let round: unknown;
    server.use(
      http.post("/api/datasets/:datasetId/selection/summary", () =>
        HttpResponse.json(summaryOf(0, 10)),
      ),
      http.post(
        "/api/datasets/:datasetId/selection/rounds",
        async ({ request }) => {
          round = await request.json();
          return HttpResponse.json({ rev: 1 });
        },
      ),
    );
    let filter = noFilter;
    const { snapshot, onSelectionChanged, onLoadedRowsToggled } =
      renderSelection(() => filter);
    await waitFor(() => {
      expect(snapshot().summary).not.toBeNull();
    });

    filter = { filterModel: north, areaId: AREA_ID };
    act(() => {
      snapshot().actions.toggleAll();
    });

    expect(onLoadedRowsToggled).toHaveBeenCalledWith(true);
    expect(snapshot().headerState).toBe("all");
    await waitFor(() => {
      expect(round).toBeDefined();
    });
    expect(onSelectionChanged).not.toHaveBeenCalled();
    expect(round).toEqual({
      op: "add",
      filter_model: north,
      area_id: AREA_ID,
    });
  });

  it("takes the filter's rows back out when the box is full", async () => {
    let round: unknown;
    server.use(
      http.post("/api/datasets/:datasetId/selection/summary", () =>
        HttpResponse.json(summaryOf(10, 10)),
      ),
      http.post(
        "/api/datasets/:datasetId/selection/rounds",
        async ({ request }) => {
          round = await request.json();
          return HttpResponse.json({ rev: 2 });
        },
      ),
    );
    const { snapshot, onLoadedRowsToggled } = renderSelection();
    await waitFor(() => {
      expect(snapshot().headerState).toBe("all");
    });

    act(() => {
      snapshot().actions.toggleAll();
    });

    expect(onLoadedRowsToggled).toHaveBeenCalledWith(false);
    expect(snapshot().headerState).toBe("none");
    await waitFor(() => {
      expect(round).toEqual({ op: "sub", filter_model: {}, area_id: null });
    });
  });

  it("puts the rows back and reloads them when a select-all write fails", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/selection/rounds", () =>
        HttpResponse.json({ title: "Forbidden" }, { status: 403 }),
      ),
    );
    const { snapshot, onSelectionChanged } = renderSelection();
    await waitFor(() => {
      expect(snapshot().summary).not.toBeNull();
    });

    act(() => {
      snapshot().actions.toggleAll();
    });

    await waitFor(() => {
      expect(snapshot().error).not.toBeNull();
    });
    expect(onSelectionChanged).toHaveBeenCalled();
  });

  it("unticks the rows on screen at once when cleared", async () => {
    let isCleared = false;
    server.use(
      http.delete("/api/datasets/:datasetId/selection", () => {
        isCleared = true;
        return HttpResponse.json({ rev: 2 });
      }),
    );
    const { snapshot, onLoadedRowsToggled, onSelectionChanged } =
      renderSelection();

    act(() => {
      snapshot().actions.clear();
    });

    expect(onLoadedRowsToggled).toHaveBeenCalledWith(false);
    expect(snapshot().headerState).toBe("none");
    await waitFor(() => {
      expect(isCleared).toBe(true);
    });
    expect(onSelectionChanged).not.toHaveBeenCalled();
  });

  it("ticks and unticks one row, and clears everything", async () => {
    const rows: unknown[] = [];
    let isCleared = false;
    server.use(
      http.post(
        "/api/datasets/:datasetId/selection/rows",
        async ({ request }) => {
          rows.push(await request.json());
          return HttpResponse.json({ rev: 1 });
        },
      ),
      http.delete("/api/datasets/:datasetId/selection", () => {
        isCleared = true;
        return HttpResponse.json({ rev: 2 });
      }),
    );
    const { snapshot } = renderSelection();

    act(() => {
      snapshot().actions.toggleRow(MARIO_ID, true);
    });
    await waitFor(() => {
      expect(rows).toHaveLength(1);
    });
    act(() => {
      snapshot().actions.toggleRow(MARIO_ID, false);
    });
    await waitFor(() => {
      expect(rows).toHaveLength(2);
    });
    act(() => {
      snapshot().actions.clear();
    });

    await waitFor(() => {
      expect(isCleared).toBe(true);
    });
    expect(rows).toEqual([
      { op: "add", row_id: MARIO_ID },
      { op: "sub", row_id: MARIO_ID },
    ]);
  });

  it("shows one row's new state at once, without locking the boxes or reloading", async () => {
    let isWritten = false;
    server.use(
      http.post("/api/datasets/:datasetId/selection/rows", () => {
        isWritten = true;
        return HttpResponse.json({ rev: 1 });
      }),
    );
    const { snapshot, onRowToggled, onSelectionChanged } = renderSelection();

    act(() => {
      snapshot().actions.toggleRow(MARIO_ID, true);
    });

    expect(onRowToggled).toHaveBeenCalledWith(MARIO_ID, true);
    await waitFor(() => {
      expect(isWritten).toBe(true);
    });
    expect(onSelectionChanged).not.toHaveBeenCalled();
  });

  it("sends quick presses on a row in the order they were made", async () => {
    const ops: unknown[] = [];
    let isFirstHeld = true;
    server.use(
      http.post(
        "/api/datasets/:datasetId/selection/rows",
        async ({ request }) => {
          const body = (await request.json()) as { op: string };
          if (isFirstHeld) {
            // The first write is slow: the second must still land after it.
            isFirstHeld = false;
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
          ops.push(body.op);
          return HttpResponse.json({ rev: 1 });
        },
      ),
    );
    const { snapshot } = renderSelection();

    act(() => {
      snapshot().actions.toggleRow(MARIO_ID, true);
      snapshot().actions.toggleRow(MARIO_ID, false);
    });

    await waitFor(() => {
      expect(ops).toEqual(["add", "sub"]);
    });
  });

  it("puts the box back, reports the failed write and refreshes the rows", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/selection/rows", () =>
        HttpResponse.json({ title: "Forbidden" }, { status: 403 }),
      ),
    );
    const { snapshot, onSelectionChanged, onRowToggled } = renderSelection();

    act(() => {
      snapshot().actions.toggleRow(MARIO_ID, true);
    });

    await waitFor(() => {
      expect(snapshot().error).not.toBeNull();
    });
    expect(onRowToggled.mock.calls).toEqual([
      [MARIO_ID, true],
      [MARIO_ID, false],
    ]);
    expect(onSelectionChanged).toHaveBeenCalled();
  });

  it("recounts under the new filter when told it changed", async () => {
    const filters: unknown[] = [];
    server.use(
      http.post(
        "/api/datasets/:datasetId/selection/summary",
        async ({ request }) => {
          filters.push(await request.json());
          return HttpResponse.json(summaryOf(0, 5));
        },
      ),
    );
    const { result } = renderSelection(() => ({
      filterModel: north,
      areaId: AREA_ID,
    }));
    await waitFor(() => {
      expect(filters).toHaveLength(1);
    });

    act(() => {
      result.current.filterChanged();
    });

    await waitFor(() => {
      expect(filters).toContainEqual({ filter_model: north, area_id: AREA_ID });
    });
  });
});
