import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { server } from "../../../../../tests/msw/server";

import {
  datasetFeatureQueryKey,
  fetchDatasetFeature,
  identifyFeature,
} from "./features";

const DATASET_ID = "DST-01JD0000000000000000000000";
const MARIO_ID = "6f1c2b0e-4d6a-4b8e-9c3f-2a7d5e8b1c40";
const click = { lon: 34.78, lat: 32.08, tolerance: 0.0005 };

const problem = (status: number) =>
  HttpResponse.json(
    { type: "about:blank", title: "Error", status },
    { status },
  );

describe("identifyFeature", () => {
  it("returns the mario_id of the feature under the click", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/features/identify", () =>
        HttpResponse.json({ mario_id: MARIO_ID }),
      ),
    );

    await expect(identifyFeature(DATASET_ID, click)).resolves.toBe(MARIO_ID);
  });

  it("returns null for a click on empty ground", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/features/identify", () =>
        HttpResponse.json({ mario_id: null }),
      ),
    );

    await expect(identifyFeature(DATASET_ID, click)).resolves.toBeNull();
  });

  it("sends the point and tolerance for the Dataset in the path", async () => {
    let seen: unknown;
    server.use(
      http.post(
        "/api/datasets/:datasetId/features/identify",
        async ({ params, request }) => {
          seen = { datasetId: params.datasetId, body: await request.json() };
          return HttpResponse.json({ mario_id: null });
        },
      ),
    );

    await identifyFeature(DATASET_ID, click);

    expect(seen).toEqual({ datasetId: DATASET_ID, body: click });
  });

  it("throws when the API answers with a problem", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/features/identify", () =>
        problem(422),
      ),
    );

    await expect(identifyFeature(DATASET_ID, click)).rejects.toThrow(
      "Failed to identify the feature",
    );
  });
});

describe("fetchDatasetFeature", () => {
  it("returns the feature with its geometry, bbox and raw columns", async () => {
    const feature = {
      mario_id: MARIO_ID,
      geometry: { type: "Point", coordinates: [34.78, 32.08] },
      bbox: [34.78, 32.08, 34.78, 32.08],
      properties: { mario_id: MARIO_ID, name: "Pole 7" },
    };
    server.use(
      http.get("/api/datasets/:datasetId/features/:marioId", ({ params }) =>
        params.marioId === MARIO_ID ? HttpResponse.json(feature) : problem(404),
      ),
    );

    await expect(fetchDatasetFeature(DATASET_ID, MARIO_ID)).resolves.toEqual(
      feature,
    );
  });

  it("throws when the feature is not found", async () => {
    server.use(
      http.get("/api/datasets/:datasetId/features/:marioId", () =>
        problem(404),
      ),
    );

    await expect(fetchDatasetFeature(DATASET_ID, MARIO_ID)).rejects.toThrow(
      "Failed to load the feature",
    );
  });
});

describe("datasetFeatureQueryKey", () => {
  it("scopes the feature under its Dataset", () => {
    expect(datasetFeatureQueryKey(DATASET_ID, MARIO_ID)).toEqual([
      "datasets",
      DATASET_ID,
      "features",
      MARIO_ID,
    ]);
  });
});
