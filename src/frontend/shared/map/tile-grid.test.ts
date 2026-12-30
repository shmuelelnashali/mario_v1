import { describe, expect, it } from "vitest";

import { createTileGrid4326, tileResolutions } from "./tile-grid";

describe("tileResolutions", () => {
  it("makes zoom 0 one 180-degree tile across 256 pixels", () => {
    const [zoom0] = tileResolutions(0);

    expect(zoom0).toBe(0.703125);
  });

  it("halves the resolution at every zoom", () => {
    const resolutions = tileResolutions(3);

    expect(resolutions).toEqual([0.703125, 0.3515625, 0.17578125, 0.087890625]);
  });
});

describe("createTileGrid4326", () => {
  it("puts the origin at the north-west corner", () => {
    const grid = createTileGrid4326();

    expect(grid.getOrigin(0)).toEqual([-180, 90]);
  });

  it("addresses Colorado at zoom 8 as the tile features_tiles serves for it", () => {
    const grid = createTileGrid4326();

    // 8/106/72 is the tile the SQL envelope formula puts over (-105, 39).
    const tileCoord = grid.getTileCoordForCoordAndZ([-105, 39], 8);

    expect(tileCoord).toEqual([8, 106, 72]);
  });
});
