import { afterEach, describe, expect, it, vi } from "vitest";

import {
  attachRunMeasurement,
  clearRunMeasurement,
  setRunMeasurement,
  subscribeRunMeasurement,
} from "../../service/run-measurement";

const progress = {
  type: "progress" as const,
  run_id: "RUN-1",
  stage: "indexing:roads",
};

describe("run measurement", () => {
  afterEach(() => {
    clearRunMeasurement("RUN-1");
    vi.useRealTimers();
  });

  it("attaches a count only while that stage is current", () => {
    setRunMeasurement("RUN-1", {
      stage: "indexing:roads",
      loaded: 1,
      total: 4,
      unit: "indexes",
    });

    expect(attachRunMeasurement(progress, "RUN-1")).toMatchObject({
      measured_loaded: 1,
      measured_total: 4,
      measured_unit: "indexes",
    });
    expect(
      attachRunMeasurement(
        { ...progress, stage: "seeding_work:roads" },
        "RUN-1",
      ),
    ).toEqual({ ...progress, stage: "seeding_work:roads" });

    setRunMeasurement("RUN-1", {
      stage: "indexing:roads",
      loaded: 1,
      total: 0,
      unit: "rows",
    });
    expect(attachRunMeasurement(progress, "RUN-1").measured_unit).toBe(
      "indexes",
    );

    clearRunMeasurement("RUN-1");
    expect(attachRunMeasurement(progress, "RUN-1")).toEqual(progress);
  });

  it("notifies subscribers immediately on the first update and on completion", () => {
    vi.useFakeTimers();
    const heard: number[] = [];
    const unsubscribe = subscribeRunMeasurement("RUN-1", (measurement) => {
      heard.push(measurement.loaded);
    });

    setRunMeasurement("RUN-1", {
      stage: "indexing:roads",
      loaded: 1,
      total: 4,
      unit: "indexes",
    });
    expect(heard).toEqual([1]);

    setRunMeasurement("RUN-1", {
      stage: "indexing:roads",
      loaded: 2,
      total: 4,
      unit: "indexes",
    });
    expect(heard).toEqual([1]);

    vi.advanceTimersByTime(100);
    expect(heard).toEqual([1, 2]);

    setRunMeasurement("RUN-1", {
      stage: "indexing:roads",
      loaded: 4,
      total: 4,
      unit: "indexes",
    });
    expect(heard).toEqual([1, 2, 4]);

    unsubscribe();
  });
});
