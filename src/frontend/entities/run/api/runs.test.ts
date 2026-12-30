import { describe, expect, it } from "vitest";

import { configureApiClient } from "@/shared/api/client";

import { fetchRun, runQueryKey } from "./runs";

describe("run api", () => {
  it("loads a run by id", async () => {
    configureApiClient();
    const run = await fetchRun("RUN-TEST-1");
    expect(run.id).toBe("RUN-TEST-1");
    expect(run.status).toBe("running");
    expect(runQueryKey("RUN-TEST-1")).toEqual(["runs", "RUN-TEST-1"]);
  });
});
