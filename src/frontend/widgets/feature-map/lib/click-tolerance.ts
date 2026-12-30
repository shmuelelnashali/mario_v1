/** A click never lands exactly on a line or a point: a few pixels of slack. */
const CLICK_SLACK_PX = 5;

/** The API's ceiling; zoomed far out, 5px would span several degrees. */
const MAX_TOLERANCE_DEG = 1;

/**
 * Click slack in degrees — map units, since the map is EPSG:4326 — at the
 * view's current resolution (degrees per pixel).
 */
export function clickTolerance(resolution: number): number {
  return Math.min(resolution * CLICK_SLACK_PX, MAX_TOLERANCE_DEG);
}
