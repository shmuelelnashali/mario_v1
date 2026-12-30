import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { server } from "../../../../../tests/msw/server";

import { createArea, EmptyAreaError } from "./areas";
import type { AreaGeometry } from "./areas";

const DATASET_ID = "DST-01JD0000000000000000000000";
const AREA_ID = "ARA-01JD0000000000000000000000";
const geometry: AreaGeometry = {
  type: "Polygon",
  coordinates: [
    [
      [34.7, 32.0],
      [34.9, 32.0],
      [34.9, 32.2],
      [34.7, 32.0],
    ],
  ],
};

describe("createArea", () => {
  it("sends the drawn polygon and returns the stored id", async () => {
    let body: unknown;
    server.use(
      http.post("/api/datasets/:datasetId/areas", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: AREA_ID }, { status: 201 });
      }),
    );

    const id = await createArea(DATASET_ID, geometry);

    expect({ id, body }).toEqual({ id: AREA_ID, body: { geometry } });
  });

  it("raises EmptyAreaError when the server finds no area in the shape", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/areas", () =>
        HttpResponse.json(
          { title: "Validation failed", detail: "The drawn area has no area" },
          { status: 422 },
        ),
      ),
    );

    await expect(createArea(DATASET_ID, geometry)).rejects.toBeInstanceOf(
      EmptyAreaError,
    );
  });

  it("raises a plain error for any other failure", async () => {
    server.use(
      http.post("/api/datasets/:datasetId/areas", () =>
        HttpResponse.json({ title: "Forbidden" }, { status: 403 }),
      ),
    );

    const failure = createArea(DATASET_ID, geometry);

    await expect(failure).rejects.toThrow("Failed to store the drawn area");
  });
});
