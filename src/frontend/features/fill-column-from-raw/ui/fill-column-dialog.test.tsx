import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetGridColumn } from "@/entities/dataset";
import { copy } from "@/shared/copy";

import { server } from "../../../../../tests/msw/server";

import { FillColumnDialog } from "./fill-column-dialog";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const DATASET_ID = "DST-01JD0000000000000000000000";
const text = copy.processing.fillColumn;

const col = (id: string): DatasetGridColumn => ({
  id,
  filter_id: id,
  kind: "text",
  edit: null,
});

const runBody = (status: string, result: unknown = null) => ({
  id: "RUN-1",
  operation_type: "column_fill",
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

const BUILDINGS = { id: "CTB-1", name: "מבנים" };
const PARKS = { id: "CTB-2", name: "פארקים" };

/** An enrichment column the given tables fill from a raw column. */
const mapped = (
  id: string,
  rawTables: { id: string; name: string }[],
): DatasetGridColumn => ({
  ...col(id),
  edit: {
    fill_mode: "raw_column",
    data_type: "text",
    parent_id: null,
    labels: {},
    raw_tables: rawTables,
  },
});

function serveMappings(
  items: {
    target_table_id: string;
    field_key: string;
    raw_column: string;
    write_mode?: "only_empty" | "overwrite";
  }[],
) {
  server.use(
    http.get("/api/datasets/:datasetId/suggestions/column-mappings", () =>
      HttpResponse.json({
        items: items.map((item) => ({
          write_mode: "only_empty",
          ...item,
          updated_at: "2026-01-01T00:00:00.000Z",
        })),
      }),
    ),
  );
}

/** The raw column picker, once the dialog has the mappings. */
const rawColumnSelect = () => screen.findByLabelText(text.rawColumn);

function renderDialog(target: DatasetGridColumn = col("land_use")) {
  const onFilled = vi.fn();
  const onClose = vi.fn();
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <FillColumnDialog
        datasetId={DATASET_ID}
        target={target}
        rawColumns={[col("mario_id"), col("use_txt"), col("name")]}
        onClose={onClose}
        onFilled={onFilled}
      />
    </QueryClientProvider>,
  );
  lastOnFilled = onFilled;
  return { onFilled, onClose };
}

let lastOnFilled = vi.fn();

/** The fill's run ended and the grids were told to reload. */
const fillEnded = () =>
  waitFor(() => {
    expect(lastOnFilled).toHaveBeenCalledOnce();
  });

function serveFill(finalStatus: string) {
  let body: unknown;
  server.use(
    http.post(
      "/api/datasets/:datasetId/suggestions/column-fill",
      async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(runBody("queued"), { status: 202 });
      },
    ),
    http.get("/api/runs/:runId", () =>
      HttpResponse.json(runBody(finalStatus, { written: 1200, skipped: 30 })),
    ),
  );
  return () => body;
}

beforeEach(() => {
  serveMappings([]);
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
});

// No Vitest globals, so Testing Library cannot clean up on its own.
afterEach(() => {
  cleanup();
});

describe("FillColumnDialog", () => {
  it("offers the raw columns, not the system id", async () => {
    renderDialog();

    const select = await rawColumnSelect();
    const options = Array.from(
      (select as HTMLSelectElement).options,
      (option) => option.value,
    );
    expect(options).toEqual(["", "use_txt", "name"]);
    expect(screen.getByRole("button", { name: text.submit })).toBeDisabled();
  });

  it("starts the fill, closes, and tells the counts when the run ends", async () => {
    const sentBody = serveFill("completed");
    const { onClose } = renderDialog();

    await userEvent.selectOptions(await rawColumnSelect(), "use_txt");
    await userEvent.selectOptions(
      screen.getByLabelText(text.writeMode),
      "overwrite",
    );
    await userEvent.click(screen.getByRole("button", { name: text.submit }));

    await fillEnded();
    expect(sentBody()).toEqual({
      field_key: "land_use",
      raw_column: "use_txt",
      write_mode: "overwrite",
      target_table_id: null,
    });
    expect(onClose).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith(`${text.done}: land_use`, {
      description: expect.stringContaining("1,200") as unknown,
    });
  });

  it("fills the one table that fills the column, without asking", async () => {
    const sentBody = serveFill("completed");
    renderDialog(mapped("material", [BUILDINGS]));

    await userEvent.selectOptions(await rawColumnSelect(), "use_txt");
    await userEvent.click(screen.getByRole("button", { name: text.submit }));

    await fillEnded();
    expect(screen.queryByLabelText(text.scope)).not.toBeInTheDocument();
    expect(sentBody()).toMatchObject({ target_table_id: "CTB-1" });
  });

  it("fills all the tables and the unassigned rows unless one table is picked", async () => {
    renderDialog(mapped("status", [BUILDINGS, PARKS]));

    const scope = await screen.findByLabelText(text.scope);
    const options = Array.from(
      (scope as HTMLSelectElement).options,
      (option) => option.text,
    );

    expect(options).toEqual([text.scopeAll, "מבנים", "פארקים"]);
    expect(scope).toHaveValue("");
  });

  it("fills only the table picked", async () => {
    const sentBody = serveFill("completed");
    renderDialog(mapped("status", [BUILDINGS, PARKS]));

    await userEvent.selectOptions(await rawColumnSelect(), "name");
    await userEvent.selectOptions(screen.getByLabelText(text.scope), "CTB-2");
    await userEvent.click(screen.getByRole("button", { name: text.submit }));

    await fillEnded();
    expect(sentBody()).toMatchObject({ target_table_id: "CTB-2" });
  });

  it("shows which raw column fills the column now, per table", async () => {
    serveMappings([
      { target_table_id: "CTB-1", field_key: "status", raw_column: "kind" },
      { target_table_id: "CTB-2", field_key: "other", raw_column: "x" },
    ]);
    renderDialog(mapped("status", [BUILDINGS, PARKS]));

    const current = await screen.findByRole("region", {
      name: text.currentMapping,
    });

    expect(current).toHaveTextContent(`מבנים: ${text.fromRaw} kind`);
    expect(current).not.toHaveTextContent("פארקים");
  });

  it("says when the column has no mapping yet", async () => {
    renderDialog(mapped("status", [BUILDINGS]));

    expect(await screen.findByText(text.noMapping)).toBeVisible();
  });

  it("says so when the fill's run fails, and still reloads", async () => {
    serveFill("failed");
    renderDialog();

    await userEvent.selectOptions(await rawColumnSelect(), "name");
    await userEvent.click(screen.getByRole("button", { name: text.submit }));

    await fillEnded();
    expect(toast.error).toHaveBeenCalledWith(`${text.failed}: land_use`);
  });

  it("stays open and says so when the fill does not start", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/suggestions/column-fill", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Conflict", status: 409 },
          { status: 409 },
        ),
      ),
    );
    const { onClose } = renderDialog();

    await userEvent.selectOptions(await rawColumnSelect(), "name");
    await userEvent.click(screen.getByRole("button", { name: text.submit }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      text.startFailed,
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("opens a mapped column on its mapping, to edit", async () => {
    serveMappings([
      {
        target_table_id: "CTB-1",
        field_key: "material",
        raw_column: "use_txt",
        write_mode: "overwrite",
      },
    ]);
    renderDialog(mapped("material", [BUILDINGS]));

    expect(await rawColumnSelect()).toHaveValue("use_txt");
    expect(screen.getByLabelText(text.writeMode)).toHaveValue("overwrite");
    expect(screen.getByRole("heading")).toHaveTextContent(text.editTitle);
    expect(screen.getByRole("button", { name: text.update })).toBeEnabled();
  });

  it("sends the edited mapping in place of the old one", async () => {
    serveMappings([
      {
        target_table_id: "CTB-1",
        field_key: "material",
        raw_column: "use_txt",
      },
    ]);
    const sentBody = serveFill("completed");
    renderDialog(mapped("material", [BUILDINGS]));

    await userEvent.selectOptions(await rawColumnSelect(), "name");
    await userEvent.click(screen.getByRole("button", { name: text.update }));

    await fillEnded();
    expect(sentBody()).toEqual({
      field_key: "material",
      raw_column: "name",
      write_mode: "only_empty",
      target_table_id: "CTB-1",
    });
  });

  it("opens on all the tables when they share one mapping", async () => {
    serveMappings([
      { target_table_id: "CTB-1", field_key: "status", raw_column: "name" },
      { target_table_id: "CTB-2", field_key: "status", raw_column: "name" },
    ]);
    renderDialog(mapped("status", [BUILDINGS, PARKS]));

    expect(await rawColumnSelect()).toHaveValue("name");
    expect(screen.getByLabelText(text.scope)).toHaveValue("");
  });

  it("opens on the mapped table, and shows another table's mapping when picked", async () => {
    serveMappings([
      { target_table_id: "CTB-1", field_key: "status", raw_column: "name" },
      {
        target_table_id: "CTB-2",
        field_key: "status",
        raw_column: "use_txt",
        write_mode: "overwrite",
      },
    ]);
    renderDialog(mapped("status", [BUILDINGS, PARKS]));
    const select = await rawColumnSelect();
    expect(screen.getByLabelText(text.scope)).toHaveValue("CTB-1");

    await userEvent.selectOptions(screen.getByLabelText(text.scope), "CTB-2");

    expect(select).toHaveValue("use_txt");
    expect(screen.getByLabelText(text.writeMode)).toHaveValue("overwrite");
  });

  it("leaves the raw column unpicked when the mapped one is gone", async () => {
    serveMappings([
      { target_table_id: "CTB-1", field_key: "material", raw_column: "gone" },
    ]);
    renderDialog(mapped("material", [BUILDINGS]));

    expect(await rawColumnSelect()).toHaveValue("");
  });

  it("closes from the close button", async () => {
    const { onClose } = renderDialog();
    await rawColumnSelect();

    await userEvent.click(screen.getByRole("button", { name: text.cancel }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});
