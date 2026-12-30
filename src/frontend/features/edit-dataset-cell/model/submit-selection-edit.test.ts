import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RunResponse } from "@/shared/api/generated";
import { copy } from "@/shared/copy";

import { server } from "../../../../../tests/msw/server";

import { submitSelectionEdit } from "./submit-selection-edit";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const DATASET_ID = "DST-01JD0000000000000000000000";
const URL = "/api/datasets/:datasetId/selection/cells";
const text = copy.processing.cellEdit.selection;

const edit = {
  fieldKey: "status",
  columnName: "סטטוס",
  value: "PLANNED",
  valueText: "PLANNED",
  count: 4,
};

const run = (overrides: Partial<RunResponse> = {}): RunResponse => ({
  id: "RUN-1",
  operation_type: "selection_edit",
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

const problem = (status: number) =>
  HttpResponse.json({ type: "about:blank", title: "x", status }, { status });

/** The edit, with a tracker that ends the run as given. */
function submit(finished: RunResponse) {
  const calls = {
    track: vi.fn(() => Promise.resolve(finished)),
    onStarted: vi.fn(),
    onSaved: vi.fn(),
  };
  return {
    calls,
    done: submitSelectionEdit({ datasetId: DATASET_ID, edit, ...calls }),
  };
}

const completed = (result: Record<string, unknown>) =>
  run({ status: "completed", progress: 100, result });

describe("submitSelectionEdit", () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.success).mockClear();
  });

  it("starts the run with the confirmed count, closes the popup and follows it", async () => {
    let body: unknown;
    server.use(
      http.post(URL, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(run(), { status: 202 });
      }),
    );
    const { calls, done } = submit(
      completed({ outcome: "done", changed: 3, skipped: 1 }),
    );

    await done;

    expect(body).toEqual({
      field_key: "status",
      value: "PLANNED",
      expected_selected: 4,
    });
    expect(calls.onStarted).toHaveBeenCalledOnce();
    expect(calls.track).toHaveBeenCalledWith(
      "RUN-1",
      `${text.progressLabel} סטטוס`,
    );
    expect(calls.onSaved).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith(
      `${text.savedPrefix} 3 ${text.savedSuffix}`,
    );
  });

  it("says the selection changed and reloads when the count no longer holds", async () => {
    server.use(http.post(URL, () => problem(409)));
    const { calls, done } = submit(run());

    await done;

    expect(toast.error).toHaveBeenCalledWith(text.changed);
    expect(calls.onStarted).toHaveBeenCalledOnce();
    expect(calls.track).not.toHaveBeenCalled();
    expect(calls.onSaved).toHaveBeenCalledOnce();
  });

  it("says the selection changed when it did so while the run waited", async () => {
    server.use(http.post(URL, () => HttpResponse.json(run(), { status: 202 })));
    const { calls, done } = submit(
      completed({ outcome: "stale", changed: 0, skipped: 0 }),
    );

    await done;

    expect(toast.error).toHaveBeenCalledWith(text.changed);
    expect(calls.onSaved).toHaveBeenCalledOnce();
  });

  it("says when the selection holds too many hierarchy combinations", async () => {
    server.use(http.post(URL, () => HttpResponse.json(run(), { status: 202 })));
    const { calls, done } = submit(
      completed({ outcome: "too_many_groups", changed: 0, skipped: 0 }),
    );

    await done;

    expect(toast.error).toHaveBeenCalledWith(text.tooMany);
    expect(calls.onSaved).not.toHaveBeenCalled();
  });

  it("reports a run that failed without reloading", async () => {
    server.use(http.post(URL, () => HttpResponse.json(run(), { status: 202 })));
    const { calls, done } = submit(run({ status: "failed" }));

    await done;

    expect(toast.error).toHaveBeenCalledWith(text.saveFailed);
    expect(calls.onSaved).not.toHaveBeenCalled();
  });

  it("reports a failure to start without reloading", async () => {
    server.use(http.post(URL, () => problem(500)));
    const { calls, done } = submit(run());

    await done;

    expect(toast.error).toHaveBeenCalledWith(text.saveFailed);
    expect(calls.onStarted).toHaveBeenCalledOnce();
    expect(calls.onSaved).not.toHaveBeenCalled();
  });
});
