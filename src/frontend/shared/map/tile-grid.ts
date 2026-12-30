import TileGrid from "ol/tilegrid/TileGrid";

/** The map and its tiles share one projection; tile functions in the work DB assume it. */
export const MAP_PROJECTION = "EPSG:4326";

export const WORLD_EXTENT: readonly [number, number, number, number] = [
  -180, -90, 180, 90,
];

const TILE_SIZE = 256;

const MAX_TILE_ZOOM = 21;

/**
 * Degrees per pixel at each tile zoom. Zoom 0 is two 180-degree tiles of
 * 256px, each further zoom halves it — the grid `features_tiles` computes its
 * envelopes on (work migration 0002). Changing one without the other draws
 * every tile in the wrong place.
 */
export function tileResolutions(maxZoom: number = MAX_TILE_ZOOM): number[] {
  return Array.from(
    { length: maxZoom + 1 },
    (_, zoom) => 180 / TILE_SIZE / 2 ** zoom,
  );
}

/** Origin at the north-west corner, y growing south — as in the tile function. */
export function createTileGrid4326(): TileGrid {
  const [minX, , , maxY] = WORLD_EXTENT;
  return new TileGrid({
    extent: [...WORLD_EXTENT],
    origin: [minX, maxY],
    resolutions: tileResolutions(),
    tileSize: TILE_SIZE,
  });
}
