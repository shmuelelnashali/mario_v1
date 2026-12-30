import { act, cleanup, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import type { RunResponse } from "@/shared/api/generated";

import { server } from "../../../../../tests/msw/server";

import { RunTrackerProvider, useRunTracker } from "../model/run-tracker";
import type { RunTracker } from "../model/run-tracker";
import { RunProgressBar } from "./run-progress-bar";

const run = (overrides: Partial<RunResponse>): RunResponse => ({
  id: "RUN-1",
  operation_type: "column_fill",
  status: "running",
  progress: 0,
  stage: null,
  error_message: null,
  cancel_requested: false,
  dataset_id: "DST-1",
  result: null,
  subject_id: null,
  created_by: "USR-1",
  created_at: "2026-01-01T00:00:00.000Z",
  started_at: null,
  finished_at: null,
  ...overrides,
});

afterEach(() => {
  cleanup();
});

/** The bar on a page, and the page's tracker to start following a run. */
function renderPage() {
  const page: { tracker: RunTracker | null } = { tracker: null };
  function Probe() {
    page.tracker = useRunTracker();
    return null;
  }
  render(
    <RunTrackerProvider>
      <RunProgressBar />
      <Probe />
    </RunTrackerProvider>,
  );
  return page;
}

describe("RunProgressBar", () => {
  it("shows nothing while no run is followed", () => {
    renderPage();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the followed run's label and percent, and goes when it ends", async () => {
    const states = [
      run({ progress: 40 }),
      run({ status: "completed", progress: 100 }),
    ];
    server.use(
      http.get("/api/runs/:runId", () =>
        HttpResponse.json(states.shift() ?? run({ status: "completed" })),
      ),
    );
    const page = renderPage();

    let done: Promise<RunResponse> | undefined;
    act(() => {
      done = page.tracker?.track("RUN-1", "תקנון עמודה material");
    });

    const bar = await screen.findByRole("progressbar", {
      name: "תקנון עמודה material",
    });
    await screen.findByText("40%");
    expect(bar.getAttribute("aria-valuenow")).toBe("40");
    expect(page.tracker?.isBusy).toBe(true);
    await act(async () => {
      await done;
    });
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(page.tracker?.isBusy).toBe(false);
  });
});
