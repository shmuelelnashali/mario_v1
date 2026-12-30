import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { server } from "../../../../../tests/msw/server";

import { locateRow } from "./locate-row";

const DATASET_ID = "DST-01JD0000000000000000000000";
const MARIO_ID = "6f1c2b0e-4d6a-4b8e-9c3f-2a7d5e8b1c40";
const CURSOR = "0b8f3c2a-1e4d-4c6b-8a9f-7d2e5c1b3a60";
const filterModel = {
  city: { filterType: "text" as const, type: "equals" as const, filter: "x" },
};
const AREA_ID = "ARA-01JD0000000000000000000000";
const lookup = {
  marioId: MARIO_ID,
  filterModel,
  areaId: AREA_ID,
  pageSize: 100,
};

describe("locateRow", () => {
  it("returns the row's index and the cursor that opens its page", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/rows/locate", () =>
        HttpResponse.json({ row_index: 1234, page_cursor: CURSOR }),
      ),
    );

    await expect(locateRow(DATASET_ID, lookup)).resolves.toEqual({
      rowIndex: 1234,
      pageCursor: CURSOR,
    });
  });

  it("returns null when the filter hides the row", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/rows/locate", () =>
        HttpResponse.json({ row_index: null, page_cursor: null }),
      ),
    );

    await expect(locateRow(DATASET_ID, lookup)).resolves.toBeNull();
  });

  it("sends the id and filter model in the API's snake_case body", async () => {
    let body: unknown;
    server.use(
      http.post("/api/datasets/:datasetId/rows/locate", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ row_index: 0, page_cursor: null });
      }),
    );

    await locateRow(DATASET_ID, lookup);

    expect(body).toEqual({
      mario_id: MARIO_ID,
      filter_model: filterModel,
      area_id: AREA_ID,
      page_size: 100,
    });
  });

  it("throws when the API answers with a problem", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/rows/locate", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Unprocessable Entity", status: 422 },
          { status: 422 },
        ),
      ),
    );

    await expect(locateRow(DATASET_ID, lookup)).rejects.toThrow(
      "Failed to locate the row",
    );
  });
});
