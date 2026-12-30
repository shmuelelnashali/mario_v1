import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { server } from "../../../../../tests/msw/server";

import { fetchColumnMappings } from "./column-mappings";

const DATASET_ID = "DST-01JD0000000000000000000000";

const MAPPING = {
  target_table_id: "CTB-1",
  field_key: "material",
  raw_column: "kind",
  write_mode: "only_empty" as const,
  updated_at: "2026-01-01T00:00:00.000Z",
};

describe("fetchColumnMappings", () => {
  it("returns the Dataset's mappings", async () => {
    server.use(
      http.get("/api/datasets/:datasetId/suggestions/column-mappings", () =>
        HttpResponse.json({ items: [MAPPING] }),
      ),
    );

    await expect(fetchColumnMappings(DATASET_ID)).resolves.toEqual([MAPPING]);
  });

  it("throws when the mappings cannot be read", async () => {
    server.use(
      http.get("/api/datasets/:datasetId/suggestions/column-mappings", () =>
        HttpResponse.json(
          { type: "about:blank", title: "x", status: 403 },
          { status: 403 },
        ),
      ),
    );

    await expect(fetchColumnMappings(DATASET_ID)).rejects.toThrow();
  });
});
