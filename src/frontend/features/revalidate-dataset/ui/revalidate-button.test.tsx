import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { copy } from "@/shared/copy";

import { server } from "../../../../../tests/msw/server";

import { RevalidateButton } from "./revalidate-button";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const DATASET_ID = "DST-01JD0000000000000000000000";
const text = copy.processing.validation;

const runBody = (status: string, result: unknown = null) => ({
  id: "RUN-1",
  operation_type: "validate",
  status,
  progress: status === "completed" ? 100 : 0,
  stage: null,
  error_message: status === "failed" ? "boom" : null,
  cancel_requested: false,
  dataset_id: DATASET_ID,
  result,
  subject_id: null,
  created_by: "USR-1",
  created_at: "2026-01-01T00:00:00.000Z",
  started_at: null,
  finished_at: null,
});

type State = { is_stale: boolean; active_run_id: string | null };

function serveRun(
  finalStatus: string,
  state: State = { is_stale: false, active_run_id: null },
) {
  const started = vi.fn();
  server.use(
    http.get("/api/datasets/:datasetId/validation/state", () =>
      HttpResponse.json(state),
    ),
    http.post("/api/datasets/:datasetId/validation/run", () => {
      started();
      return HttpResponse.json(runBody("queued"), { status: 202 });
    }),
    http.get("/api/runs/:runId", () =>
      HttpResponse.json(
        runBody(finalStatus, {
          kind: "validate",
          checked: 10,
          errors: 2,
          warnings: 1,
          valid: 7,
          unassigned: 0,
        }),
      ),
    ),
  );
  return { started };
}

function renderButton() {
  const onDone = vi.fn();
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <RevalidateButton datasetId={DATASET_ID} onDone={onDone} />
    </QueryClientProvider>,
  );
  return { onDone };
}

async function enabledButton() {
  const button = await screen.findByRole("button", { name: text.rerun });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

afterEach(() => {
  cleanup();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe("RevalidateButton", () => {
  it("re-checks the Dataset, reports the counts and reloads the grids", async () => {
    serveRun("completed");
    const { onDone } = renderButton();

    await userEvent.click(await enabledButton());

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(toast.success).toHaveBeenCalledWith(
      "הבדיקה הסתיימה: 2 שורות עם שגיאות, 1 עם אזהרות, 7 תקינות",
    );
  });

  it("says so when the run fails, without reloading", async () => {
    serveRun("failed");
    const { onDone } = renderButton();

    await userEvent.click(await enabledButton());

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(text.rerunFailed);
    });
    expect(onDone).not.toHaveBeenCalled();
  });

  it("re-checks on its own when the page opens with stale results", async () => {
    const { started } = serveRun("completed", {
      is_stale: true,
      active_run_id: null,
    });
    const { onDone } = renderButton();

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(started).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledOnce();
  });

  it("does not re-check on open when the results are up to date", async () => {
    const { started } = serveRun("completed");
    const { onDone } = renderButton();

    await enabledButton();

    expect(started).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("waits for a run already in progress instead of starting another", async () => {
    const { started } = serveRun("completed", {
      is_stale: false,
      active_run_id: "RUN-1",
    });
    const { onDone } = renderButton();

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(started).not.toHaveBeenCalled();
  });

  it("says so when the re-check on open fails", async () => {
    serveRun("failed", { is_stale: true, active_run_id: null });
    const { onDone } = renderButton();

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(text.rerunFailed);
    });
    expect(onDone).not.toHaveBeenCalled();
  });
});
