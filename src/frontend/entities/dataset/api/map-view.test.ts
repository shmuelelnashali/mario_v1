import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { server } from "../../../../../tests/msw/server";

import { createMapView } from "./map-view";

const DATASET_ID = "DST-01JD0000000000000000000000";
const VIEW_ID = "MVW-0123456789abcdef0123456789abcdef";
const view = {
  filterModel: {
    city: { filterType: "text" as const, type: "equals" as const, filter: "x" },
  },
  areaId: "ARA-01JD0000000000000000000000",
};

describe("createMapView", () => {
  it("sends the filter on screen and returns the view id", async () => {
    let body: unknown;
    server.use(
      http.post("/api/datasets/:datasetId/map-views", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: VIEW_ID });
      }),
    );

    const id = await createMapView(DATASET_ID, view);

    expect({ id, body }).toEqual({
      id: VIEW_ID,
      body: { filter_model: view.filterModel, area_id: view.areaId },
    });
  });

  it("throws when the API answers with a problem", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/map-views", () =>
        HttpResponse.json({ title: "Forbidden" }, { status: 403 }),
      ),
    );

    await expect(createMapView(DATASET_ID, view)).rejects.toThrow();
  });
});
