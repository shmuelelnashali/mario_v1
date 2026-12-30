import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { server } from "../../../../../tests/msw/server";

import {
  fetchFieldOptions,
  patchDatasetCell,
  SelectionChangedError,
  StaleRowError,
  startSelectionEdit,
} from "./cells";

const DATASET_ID = "DST-01JD0000000000000000000000";
const ROW_ID = "WRK-01JD0000000000000000000000";
const CELL_URL = "/api/datasets/:datasetId/rows/:rowId/cells/:fieldKey";
const patch = {
  rowId: ROW_ID,
  fieldKey: "use_detail",
  value: "SCHOOL",
  rowVersion: 3,
};

describe("patchDatasetCell", () => {
  it("sends the value with the row version as If-Match", async () => {
    let ifMatch: string | null = null;
    let body: unknown;
    server.use(
      http.patch(CELL_URL, async ({ request }) => {
        ifMatch = request.headers.get("if-match");
        body = await request.json();
        return HttpResponse.json({
          row_id: ROW_ID,
          field_key: "use_detail",
          value: "SCHOOL",
          row_version: 4,
          validation_issues: [],
        });
      }),
    );

    await expect(patchDatasetCell(DATASET_ID, patch)).resolves.toEqual({
      rowVersion: 4,
      issues: [],
    });
    expect(ifMatch).toBe('"3"');
    expect(body).toEqual({ value: "SCHOOL" });
  });

  it("throws StaleRowError when the row changed since it loaded", async () => {
    server.use(
      http.patch(CELL_URL, () =>
        HttpResponse.json(
          { type: "about:blank", title: "Precondition Failed", status: 412 },
          { status: 412 },
        ),
      ),
    );

    await expect(patchDatasetCell(DATASET_ID, patch)).rejects.toBeInstanceOf(
      StaleRowError,
    );
  });

  it("throws a plain error when the server rejects the value", async () => {
    server.use(
      http.patch(CELL_URL, () =>
        HttpResponse.json(
          { type: "about:blank", title: "Invalid", status: 422 },
          { status: 422 },
        ),
      ),
    );

    await expect(patchDatasetCell(DATASET_ID, patch)).rejects.toThrow(
      "Failed to update the cell",
    );
  });
});

describe("fetchFieldOptions", () => {
  it("narrows by the table and the non-blank parent values", async () => {
    let url: URL | null = null;
    server.use(
      http.get("/api/datasets/:datasetId/options", ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json({
          items: [
            { code: "SCHOOL", present_in_table_ids: ["TBL-1"] },
            { code: "KINDERGARTEN", present_in_table_ids: ["TBL-1"] },
          ],
        });
      }),
    );

    const codes = await fetchFieldOptions(DATASET_ID, {
      fieldKey: "use_detail",
      targetTableId: "TBL-1",
      parents: { use_type: "EDUCATION", land_use: "" },
    });

    expect(codes).toEqual(["SCHOOL", "KINDERGARTEN"]);
    const params = Object.fromEntries((url as URL | null)?.searchParams ?? []);
    expect(params).toEqual({
      field_key: "use_detail",
      target_table_id: "TBL-1",
      "parent.use_type": "EDUCATION",
    });
  });

  it("asks across all tables for an unassigned row", async () => {
    let url: URL | null = null;
    server.use(
      http.get("/api/datasets/:datasetId/options", ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json({ items: [] });
      }),
    );

    await fetchFieldOptions(DATASET_ID, {
      fieldKey: "land_use",
      targetTableId: null,
      parents: {},
    });

    expect((url as URL | null)?.searchParams.has("target_table_id")).toBe(
      false,
    );
  });

  it("throws when the options cannot be loaded", async () => {
    server.use(
      http.get("/api/datasets/:datasetId/options", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Not found", status: 404 },
          { status: 404 },
        ),
      ),
    );

    await expect(
      fetchFieldOptions(DATASET_ID, {
        fieldKey: "x",
        targetTableId: null,
        parents: {},
      }),
    ).rejects.toThrow();
  });
});

describe("startSelectionEdit", () => {
  const SELECTION_URL = "/api/datasets/:datasetId/selection/cells";
  const edit = { fieldKey: "status", value: "PLANNED", expectedSelected: 4 };

  it("starts the edit's run with a fresh idempotency key", async () => {
    let key: string | null = null;
    let body: unknown;
    server.use(
      http.post(SELECTION_URL, async ({ request }) => {
        key = request.headers.get("idempotency-key");
        body = await request.json();
        return HttpResponse.json(
          {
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
          },
          { status: 202 },
        );
      }),
    );

    const run = await startSelectionEdit(DATASET_ID, edit);

    expect(run.id).toBe("RUN-1");
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(body).toEqual({
      field_key: "status",
      value: "PLANNED",
      expected_selected: 4,
    });
  });

  it("throws SelectionChangedError when the selection is another size", async () => {
    server.use(
      http.post(SELECTION_URL, () =>
        HttpResponse.json(
          { type: "about:blank", title: "Conflict", status: 409 },
          { status: 409 },
        ),
      ),
    );

    await expect(startSelectionEdit(DATASET_ID, edit)).rejects.toBeInstanceOf(
      SelectionChangedError,
    );
  });
});
