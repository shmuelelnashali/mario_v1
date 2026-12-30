import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import type { RunResponse } from "@/shared/api/generated";

import { server } from "../../../../../tests/msw/server";

import { waitForRun } from "./wait-for-run";

const DATASET_ID = "DST-01JD0000000000000000000000";
const RUN_ID = "RUN-01JD0000000000000000000000";

const run = (overrides: Partial<RunResponse>): RunResponse => ({
  id: RUN_ID,
  operation_type: "column_fill",
  status: "queued",
  progress: 0,
  stage: null,
  error_message: null,
  cancel_requested: false,
  dataset_id: DATASET_ID,
  result: null,
  subject_id: null,
  created_by: "USR-1",
  created_at: "2026-01-01T00:00:00.000Z",
  started_at: null,
  finished_at: null,
  ...overrides,
});

describe("waitForRun", () => {
  it("reports progress until the run ends", async () => {
    const states = [
      run({ status: "running", progress: 40 }),
      run({ status: "completed", progress: 100 }),
    ];
    server.use(
      http.get("/api/runs/:runId", () =>
        HttpResponse.json(states.shift() ?? run({ status: "completed" })),
      ),
    );
    const onProgress = vi.fn();

    const done = await waitForRun(RUN_ID, { onProgress, intervalMs: 0 });

    expect(done.status).toBe("completed");
    expect(onProgress).toHaveBeenCalledWith(40);
  });

  it("throws when the run cannot be read", async () => {
    server.use(
      http.get("/api/runs/:runId", () =>
        HttpResponse.json(
          { type: "about:blank", title: "x", status: 404 },
          { status: 404 },
        ),
      ),
    );

    await expect(
      waitForRun(RUN_ID, { onProgress: vi.fn(), intervalMs: 0 }),
    ).rejects.toThrow("Failed to load run");
  });
});
