import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import type { RunResponse } from "@/shared/api/generated";

import { server } from "../../../../../tests/msw/server";

import {
  getValidationState,
  startValidationRun,
  validationOutcome,
} from "./validation";

const DATASET_ID = "DST-01JD0000000000000000000000";

const run = (overrides: Partial<RunResponse>): RunResponse => ({
  id: "RUN-1",
  operation_type: "validate",
  status: "completed",
  progress: 100,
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

describe("startValidationRun", () => {
  it("starts the run with an idempotency key", async () => {
    let key: string | null = null;
    server.use(
      http.post("/api/datasets/:datasetId/validation/run", ({ request }) => {
        key = request.headers.get("Idempotency-Key");
        return HttpResponse.json(run({ status: "queued" }), { status: 202 });
      }),
    );

    const started = await startValidationRun(DATASET_ID);

    expect(started.status).toBe("queued");
    expect(key).toBeTruthy();
  });

  it("throws when the run cannot start", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/validation/run", () =>
        HttpResponse.json(
          { type: "about:blank", title: "x", status: 409 },
          { status: 409 },
        ),
      ),
    );

    await expect(startValidationRun(DATASET_ID)).rejects.toThrow(
      "Validation run failed to start",
    );
  });
});

describe("validationOutcome", () => {
  it("reads the counts of a finished run", () => {
    expect(
      validationOutcome(
        run({ result: { errors: 3, warnings: 1, valid: 90, unassigned: 6 } }),
      ),
    ).toEqual({ errors: 3, warnings: 1, valid: 90, unassigned: 6 });
  });

  it("throws for a run that did not complete", () => {
    expect(() =>
      validationOutcome(run({ status: "failed", error_message: "boom" })),
    ).toThrow("boom");
  });
});

describe("getValidationState", () => {
  it("reads whether the results are stale and the run in progress", async () => {
    server.use(
      http.get("/api/datasets/:datasetId/validation/state", () =>
        HttpResponse.json({ is_stale: true, active_run_id: "RUN-7" }),
      ),
    );

    await expect(getValidationState(DATASET_ID)).resolves.toEqual({
      isStale: true,
      activeRunId: "RUN-7",
    });
  });

  it("throws when the state cannot be read", async () => {
    server.use(
      http.get("/api/datasets/:datasetId/validation/state", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Forbidden", status: 403 },
          { status: 403 },
        ),
      ),
    );

    await expect(getValidationState(DATASET_ID)).rejects.toThrow();
  });
});
