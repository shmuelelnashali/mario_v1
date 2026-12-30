import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { server } from "../../../../../tests/msw/server";

import { fetchEnrichmentRows, fetchRawRows } from "./query-rows";

const DATASET_ID = "DST-01JD0000000000000000000000";

const request = {
  startRow: 100,
  endRow: 200,
  filterModel: {
    city: { filterType: "text" as const, type: "equals" as const, filter: "x" },
  },
  areaId: "ARA-01JD0000000000000000000000",
  after: "6f1c2b0e-4d6a-4b8e-9c3f-2a7d5e8b1c40",
  includeTotal: true,
};

describe("fetchRawRows", () => {
  it("returns the page rows and the total as lastRow", async () => {
    const page = await fetchRawRows(DATASET_ID, request);

    expect(page.lastRow).toBe(1);
    expect(page.rows[0]?.name).toBe("Item 00001");
  });

  it("queries the Dataset given in the path", async () => {
    let datasetId: unknown;
    server.use(
      http.post("/api/datasets/:datasetId/raw-rows/query", ({ params }) => {
        datasetId = params.datasetId;
        return HttpResponse.json({ rows: [], last_row: 0 });
      }),
    );

    await fetchRawRows(DATASET_ID, request);

    expect(datasetId).toBe(DATASET_ID);
  });

  it("sends the range and filter model in the API's snake_case body", async () => {
    let body: unknown;
    server.use(
      http.post(
        "/api/datasets/:datasetId/raw-rows/query",
        async ({ request: req }) => {
          body = await req.json();
          return HttpResponse.json({ rows: [], last_row: 0 });
        },
      ),
    );

    await fetchRawRows(DATASET_ID, request);

    expect(body).toEqual({
      start_row: 100,
      end_row: 200,
      filter_model: request.filterModel,
      area_id: request.areaId,
      after: request.after,
      include_total: true,
    });
  });

  it("throws when the API answers with a problem", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/raw-rows/query", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Unprocessable Entity", status: 422 },
          { status: 422 },
        ),
      ),
    );

    await expect(fetchRawRows(DATASET_ID, request)).rejects.toThrow(
      "Failed to load raw rows",
    );
  });
});

describe("fetchEnrichmentRows", () => {
  it("returns the page rows and the total as lastRow", async () => {
    const page = await fetchEnrichmentRows(DATASET_ID, request);

    expect(page.lastRow).toBe(1);
    expect(page.rows[0]?.tag).toBeNull();
  });

  it("throws when the API answers with a problem", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/enrichment-rows/query", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Server Error", status: 500 },
          { status: 500 },
        ),
      ),
    );

    await expect(fetchEnrichmentRows(DATASET_ID, request)).rejects.toThrow(
      "Failed to load enrichment rows",
    );
  });
});
