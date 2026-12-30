import TileLayer from "ol/layer/Tile";
import WMTS from "ol/source/WMTS";
import WMTSTileGrid from "ol/tilegrid/WMTS";

import { MAP_PROJECTION, WORLD_EXTENT } from "./tile-grid";

/**
 * NASA GIBS Blue Marble, served natively in EPSG:4326 — no projection change, so
 * it lines up with the MVT grid. "500m" TileMatrixSet: 512px tiles, 0.5625
 * deg/px at level 0, levels 0–7 (GIBS answers 400 past 7); deeper,
 * OpenLayers scales up the last level.
 * Same source and grid as the POC.
 */
const GIBS_URL = "https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/wmts.cgi";
const GIBS_LEVELS = 8;
const GIBS_TILE_SIZE = 512;
const GIBS_LEVEL0_RESOLUTION = 0.5625;

export function createSatelliteLayer(): TileLayer<WMTS> {
  const [minX, , , maxY] = WORLD_EXTENT;
  const levels = Array.from({ length: GIBS_LEVELS }, (_, level) => level);

  return new TileLayer({
    extent: [...WORLD_EXTENT],
    source: new WMTS({
      url: GIBS_URL,
      layer: "BlueMarble_NextGeneration",
      matrixSet: "500m",
      format: "image/jpeg",
      projection: MAP_PROJECTION,
      style: "default",
      tileGrid: new WMTSTileGrid({
        origin: [minX, maxY],
        resolutions: levels.map((level) => GIBS_LEVEL0_RESOLUTION / 2 ** level),
        matrixIds: levels.map(String),
        tileSize: GIBS_TILE_SIZE,
      }),
      crossOrigin: "anonymous",
    }),
  });
}
