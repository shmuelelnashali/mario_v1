import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { server } from "../../../../../tests/msw/server";

import { useDatasetFeature } from "./use-dataset-feature";

const DATASET_ID = "DST-01JD0000000000000000000000";
const MARIO_ID = "6f1c2b0e-4d6a-4b8e-9c3f-2a7d5e8b1c40";

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  }
  return Wrapper;
}

describe("useDatasetFeature", () => {
  it("loads the feature for the given id", async () => {
    server.use(
      http.get("/api/datasets/:datasetId/features/:marioId", ({ params }) =>
        HttpResponse.json({
          mario_id: params.marioId,
          geometry: null,
          bbox: null,
          properties: {},
        }),
      ),
    );

    const { result } = renderHook(
      () => useDatasetFeature(DATASET_ID, MARIO_ID),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.mario_id).toBe(MARIO_ID);
  });

  it("stays idle without an id", () => {
    let isRequested = false;
    server.use(
      http.get("/api/datasets/:datasetId/features/:marioId", () => {
        isRequested = true;
        return HttpResponse.json({});
      }),
    );

    const { result } = renderHook(() => useDatasetFeature(DATASET_ID, null), {
      wrapper: createWrapper(),
    });

    expect(result.current.fetchStatus).toBe("idle");
    expect(result.current.data).toBeUndefined();
    expect(isRequested).toBe(false);
  });
});
