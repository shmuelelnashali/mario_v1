import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import type { RunResponse } from "@/shared/api/generated";

import { server } from "../../../../../tests/msw/server";

import { columnFillOutcome, startColumnFill } from "./column-fill";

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

describe("startColumnFill", () => {
  it("posts the fill with a fresh idempotency key", async () => {
    let key: string | null = null;
    let body: unknown;
    server.use(
      http.post(
        "/api/datasets/:datasetId/suggestions/column-fill",
        async ({ request }) => {
          key = request.headers.get("idempotency-key");
          body = await request.json();
          return HttpResponse.json(run({}), { status: 202 });
        },
      ),
    );
    const fill = {
      field_key: "land_use",
      raw_column: "use_txt",
      write_mode: "only_empty" as const,
      target_table_id: "CTB-1",
    };

    await expect(startColumnFill(DATASET_ID, fill)).resolves.toMatchObject({
      id: RUN_ID,
    });
    expect(key).toBeTruthy();
    expect(body).toEqual(fill);
  });

  it("throws when the fill is rejected", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/suggestions/column-fill", () =>
        HttpResponse.json(
          { type: "about:blank", title: "x", status: 422 },
          { status: 422 },
        ),
      ),
    );

    await expect(
      startColumnFill(DATASET_ID, {
        field_key: "x",
        raw_column: "y",
        write_mode: "overwrite",
        target_table_id: null,
      }),
    ).rejects.toThrow();
  });
});

describe("columnFillOutcome", () => {
  it("reads the written and skipped counts", () => {
    expect(
      columnFillOutcome(
        run({ status: "completed", result: { written: 5, skipped: 2 } }),
      ),
    ).toEqual({ written: 5, skipped: 2 });
  });

  it("counts zero when the result has no counts", () => {
    expect(columnFillOutcome(run({ status: "completed" }))).toEqual({
      written: 0,
      skipped: 0,
    });
  });

  it("throws the run's error when it failed", () => {
    expect(() =>
      columnFillOutcome(run({ status: "failed", error_message: "boom" })),
    ).toThrow("boom");
  });
});
