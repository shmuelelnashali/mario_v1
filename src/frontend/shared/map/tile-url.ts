/** Martin function source serving any Dataset's raw staging table (work migration 0002). */
const DATASET_TILE_SOURCE = "dataset_tiles";

const TRAILING_SLASHES = /\/+$/;

/** OpenLayers URL template for one Martin source: `{base}/{source}/{z}/{x}/{y}`. */
export function tileUrlTemplate(martinUrl: string, source: string): string {
  const base = martinUrl.replace(TRAILING_SLASHES, "");
  return `${base}/${source}/{z}/{x}/{y}`;
}

/**
 * The viewer's selection as tile URLs name it: its key, and its revision.
 * The tile function does not read `rev`; Martin caches tiles by URL, so it
 * is what makes a selection write fetch fresh tiles.
 */
export type TileSelection = { key: string; rev: number };

/** What the tiles mark, beside the features themselves. */
export type DatasetTileOptions = {
  /** The filter on screen, compiled by the server; null when nothing filters. */
  viewId?: string | null;
  /** The viewer's selection; null when nothing is selected. */
  selection?: TileSelection | null;
};

/**
 * Tiles of one Dataset: the raw table travels as `?table=` to the tile
 * function, the filter on screen, compiled by the server, as `?view=` (each
 * feature then carries `filtered_out`), and the selection as `?selection=`
 * (each feature then carries `picked`). Neither: nothing hidden or picked.
 */
export function datasetTileUrl(
  martinUrl: string,
  tableName: string,
  { viewId = null, selection = null }: DatasetTileOptions = {},
): string {
  const table = encodeURIComponent(tableName);
  const view = viewId === null ? "" : `&view=${encodeURIComponent(viewId)}`;
  const picked =
    selection === null
      ? ""
      : `&selection=${encodeURIComponent(selection.key)}&rev=${selection.rev}`;
  return `${tileUrlTemplate(martinUrl, DATASET_TILE_SOURCE)}?table=${table}${view}${picked}`;
}
