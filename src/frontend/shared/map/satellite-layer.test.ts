import { describe, expect, it } from "vitest";

import { createSatelliteLayer } from "./satellite-layer";

describe("createSatelliteLayer", () => {
  it("asks GIBS only for the levels it serves (0–7; 8 answers 400)", () => {
    const grid = createSatelliteLayer("http://maps.test/wmts")
      .getSource()
      ?.getTileGrid();

    expect(grid?.getMaxZoom()).toBe(7);
  });

  it("loads tiles from the address it is given", () => {
    const source = createSatelliteLayer("http://maps.test/wmts").getSource();

    expect(source?.getUrls()).toEqual(["http://maps.test/wmts"]);
  });
});
