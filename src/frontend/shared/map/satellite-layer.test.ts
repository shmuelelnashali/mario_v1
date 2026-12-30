import { describe, expect, it } from "vitest";

import { createSatelliteLayer } from "./satellite-layer";

describe("createSatelliteLayer", () => {
  it("asks GIBS only for the levels it serves (0–7; 8 answers 400)", () => {
    const grid = createSatelliteLayer().getSource()?.getTileGrid();

    expect(grid?.getMaxZoom()).toBe(7);
  });
});
