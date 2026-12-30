import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { configureApiClient } from "@/shared/api/client";
import { copy } from "@/shared/copy";

import {
  createFileServiceBatchItem,
  createUploadBatchItems,
} from "../model/upload-batch";
import { UploadBatchProgress } from "./upload-batch-progress";
import { UploadFileProgressRow } from "./upload-file-progress-row";

class MockEventSource {
  onerror: ((event: Event) => void) | null = null;
  url: string;
  constructor(url: string) {
    this.url = url;
  }
  addEventListener() {}
  close() {}
}

function wrap(children: ReactNode) {
  const client = new QueryClient();
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("UploadBatchProgress", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows a progress row for each uploading file", () => {
    const files = createUploadBatchItems([
      new File(["a"], "cities.csv", { type: "text/csv" }),
      new File(["b"], "roads.shp"),
    ]).map((item) => ({
      ...item,
      status: "uploading" as const,
      uploadProgress: { loaded: 5, total: 10 },
    }));

    render(
      wrap(<UploadBatchProgress files={files} onSettledAction={vi.fn()} />),
    );

    expect(screen.getByText("cities.csv")).toBeInTheDocument();
    expect(screen.getByText("roads.shp")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", {
        name: `cities.csv: ${copy.upload.uploading}`,
      }),
    ).toHaveAttribute("aria-valuenow", "50");
  });

  it("labels a file-service layer that is still downloading", () => {
    const item = {
      ...createFileServiceBatchItem("City / poles"),
      uploadProgress: { loaded: 25, total: 100 },
    };

    render(wrap(<UploadFileProgressRow item={item} />));

    expect(
      screen.getByRole("progressbar", {
        name: `City / poles: ${copy.upload.downloadingLayer}`,
      }),
    ).toHaveAttribute("aria-valuenow", "25");
  });

  it("tracks an importing file through the run hook", async () => {
    configureApiClient();
    vi.stubGlobal("EventSource", MockEventSource);
    const onSettledAction = vi.fn();
    const { http, HttpResponse } = await import("msw");
    const { server } = await import("../../../../../tests/msw/server");
    server.use(
      http.get("/api/runs/:runId", ({ params }) =>
        HttpResponse.json({
          id: params.runId,
          operation_type: "ingestion_import",
          status: "completed",
          progress: 100,
          stage: "cleanup",
          error_message: null,
          cancel_requested: false,
          dataset_id: "DST-1",
          subject_id: "UPL-1",
          created_by: "USR-1",
          created_at: "2026-01-01T00:00:00.000Z",
          started_at: "2026-01-01T00:00:00.000Z",
          finished_at: "2026-01-01T00:01:00.000Z",
        }),
      ),
    );
    const files = createUploadBatchItems([
      new File(["a"], "cities.csv", { type: "text/csv" }),
    ]).map((item) => ({
      ...item,
      status: "importing" as const,
      uploadId: "UPL-1",
      datasetId: "DST-1",
      runId: "RUN-1",
    }));

    render(
      wrap(
        <UploadBatchProgress files={files} onSettledAction={onSettledAction} />,
      ),
    );

    await waitFor(() => {
      expect(onSettledAction).toHaveBeenCalledWith(
        files[0]?.id,
        "completed",
        null,
      );
    });
  });
});

describe("UploadFileProgressRow", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows inspect progress for a file", () => {
    const created = createUploadBatchItems([
      new File(["a"], "cities.csv", { type: "text/csv" }),
    ])[0];
    if (!created) {
      throw new Error("expected a batch item");
    }
    const item = {
      ...created,
      status: "inspecting" as const,
      inspectProgress: { loaded: 8, total: 10 },
    };
    render(
      <ul>
        <UploadFileProgressRow item={item} />
      </ul>,
    );
    expect(screen.getByText(copy.upload.inspecting)).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", {
        name: `cities.csv: ${copy.upload.inspecting}`,
      }),
    ).toHaveAttribute("aria-valuenow", "80");
  });
});
