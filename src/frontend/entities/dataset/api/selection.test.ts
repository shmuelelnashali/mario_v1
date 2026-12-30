import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { server } from "../../../../../tests/msw/server";

import {
  addSelectionRound,
  clearSelection,
  fetchSelectionSummary,
  toggleSelectionRow,
} from "./selection";

const DATASET_ID = "DST-01JD0000000000000000000000";
const MARIO_ID = "6f1c2b0e-4d6a-4b8e-9c3f-2a7d5e8b1c40";
const filterModel = {
  city: { filterType: "text" as const, type: "equals" as const, filter: "x" },
};
const AREA_ID = "ARA-01JD0000000000000000000000";
const view = { filterModel, areaId: AREA_ID };
const noFilter = { filterModel: {}, areaId: null };

function captureBody(path: string, response: object) {
  const seen: { body: unknown } = { body: undefined };
  server.use(
    http.post(path, async ({ request }) => {
      seen.body = await request.json();
      return HttpResponse.json(response);
    }),
  );
  return seen;
}

describe("selection api", () => {
  it("sends a select-all round as the filter itself", async () => {
    const seen = captureBody("/api/datasets/:datasetId/selection/rounds", {
      rev: 3,
    });

    await expect(addSelectionRound(DATASET_ID, "add", view)).resolves.toBe(3);
    expect(seen.body).toEqual({
      op: "add",
      filter_model: filterModel,
      area_id: AREA_ID,
    });
  });

  it("sends one row's tick by its row id", async () => {
    const seen = captureBody("/api/datasets/:datasetId/selection/rows", {
      rev: 4,
    });

    await expect(toggleSelectionRow(DATASET_ID, "sub", MARIO_ID)).resolves.toBe(
      4,
    );
    expect(seen.body).toEqual({ op: "sub", row_id: MARIO_ID });
  });

  it("clears every round", async () => {
    server.use(
      http.delete("/api/datasets/:datasetId/selection", () =>
        HttpResponse.json({ rev: 5 }),
      ),
    );

    await expect(clearSelection(DATASET_ID)).resolves.toBe(5);
  });

  it("maps the summary to camelCase", async () => {
    const seen = captureBody("/api/datasets/:datasetId/selection/summary", {
      selected: 10,
      selected_matching: 4,
      matching: 7,
    });

    await expect(fetchSelectionSummary(DATASET_ID, view)).resolves.toEqual({
      selected: 10,
      selectedMatching: 4,
      matching: 7,
    });
    expect(seen.body).toEqual({ filter_model: filterModel, area_id: AREA_ID });
  });

  it("throws when a write fails", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/selection/rounds", () =>
        HttpResponse.json({ title: "Forbidden" }, { status: 403 }),
      ),
    );

    await expect(
      addSelectionRound(DATASET_ID, "add", noFilter),
    ).rejects.toThrow();
  });

  it("throws when the summary fails", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/selection/summary", () =>
        HttpResponse.json({ title: "Not found" }, { status: 404 }),
      ),
    );

    await expect(fetchSelectionSummary(DATASET_ID, noFilter)).rejects.toThrow();
  });
});
