import CircleStyle from "ol/style/Circle";
import Fill from "ol/style/Fill";
import Stroke from "ol/style/Stroke";
import Style from "ol/style/Style";
import type { ColorExpression, FlatStyle } from "ol/style/flat";

// WebGL flat style: compiled into shaders, so colors are literals here rather
// than Tailwind tokens. The POC's states and colors, as RGB components: each
// state needs two colors of one hue, a translucent interior (neighbors stay
// visible through it) and an opaque edge (its outline still reads).
const RGB = {
  // Selected in the grids: what you are about to act on.
  picked: "239, 68, 68", // #ef4444
  // Kept by the filter on screen.
  matched: "245, 158, 11", // #f59e0b
  // Nothing applies.
  base: "0, 180, 255", // #00b4ff
} as const;

type ColorOf = (rgb: string) => ColorExpression;

// Interiors: faint at low zoom where features pile up several deep, solid
// enough to read up close.
const fillRamp: ColorOf = (rgb) => [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  `rgba(${rgb}, 0.12)`,
  8,
  `rgba(${rgb}, 0.2)`,
  12,
  `rgba(${rgb}, 0.28)`,
  16,
  `rgba(${rgb}, 0.4)`,
];

// A point is a few pixels across: the ramp above would leave it invisible
// at anything but the deepest zoom, so points keep one high alpha.
const dotFill: ColorOf = (rgb) => `rgba(${rgb}, 0.75)`;

// Edges of a state are opaque at every zoom: what carries the shape once the
// interior is mostly see-through, and all that shows of a tiny polygon.
const solid: ColorOf = (rgb) => `rgb(${rgb})`;

// The plain features' edges fade out with the zoom instead, as in the POC:
// at low zoom thousands of them would otherwise merge into one blue mass.
const BASE_STROKE: ColorExpression = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  `rgba(${RGB.base}, 0.5)`,
  8,
  `rgba(${RGB.base}, 0.65)`,
  12,
  `rgba(${RGB.base}, 0.8)`,
  16,
  solid(RGB.base),
];

// The POC's sizes at its default scale (its size slider's 0.5): points and
// edges grow with the zoom.
const CIRCLE_RADIUS = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  0.75,
  8,
  1.25,
  12,
  2,
  16,
  3,
];
const STROKE_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  0.3,
  8,
  0.45,
  12,
  0.7,
  16,
  1,
];

/**
 * The state's color, in the POC's priority: selected (red) over kept by the
 * filter (orange) over plain. Selected wins because what you are about to
 * act on must always show. Tiles carry `picked` (work migration 0011) and
 * `filtered_out` (0008); a tile without one reads 0 here. Without a filter
 * every feature reads `filtered_out` 0, so orange applies only while one is
 * on: otherwise the whole map would turn orange.
 */
function byState(
  of: ColorOf,
  base: ColorExpression,
  { isFiltering }: { isFiltering: boolean },
): ColorExpression {
  const matched = isFiltering
    ? [["==", ["get", "filtered_out"], 0], of(RGB.matched)]
    : [];
  return [
    "case",
    ["==", ["get", "picked"], 1],
    of(RGB.picked),
    ...matched,
    base,
  ];
}

/**
 * The features' style, with or without a filter on screen. Covers all three
 * geometry kinds: fill/stroke for polygons and lines, circle for points.
 */
export function featureStyle(filter: { isFiltering: boolean }): FlatStyle {
  return {
    "fill-color": byState(fillRamp, fillRamp(RGB.base), filter),
    "stroke-color": byState(solid, BASE_STROKE, filter),
    "stroke-width": STROKE_WIDTH,
    "circle-radius": CIRCLE_RADIUS,
    "circle-fill-color": byState(dotFill, dotFill(RGB.base), filter),
    "circle-stroke-color": byState(solid, solid(RGB.base), filter),
    "circle-stroke-width": 0.25,
  };
}

// The one focused feature, on its own layer above the tiles. A color nothing
// else on the map uses (the POC's neon green), so it reads over both the
// satellite base and the blue features.
const FOCUS_COLOR = "#39ff14";
const FOCUS_FILL = "rgba(57, 255, 20, 0.35)";
// A point is small: its fill is stronger, as in the POC.
const FOCUS_DOT_FILL = "rgba(57, 255, 20, 0.5)";

/** Polygons, lines and points alike: a thick edge, a strong fill. */
export const focusStyle = new Style({
  stroke: new Stroke({ color: FOCUS_COLOR, width: 3 }),
  fill: new Fill({ color: FOCUS_FILL }),
  image: new CircleStyle({
    radius: 8,
    stroke: new Stroke({ color: FOCUS_COLOR, width: 3 }),
    fill: new Fill({ color: FOCUS_DOT_FILL }),
  }),
});

// The drawn area: amber and dashed, as in the POC, so it reads as a frame
// around features rather than as one of them. A faint fill marks the inside
// without hiding what is under it.
const AREA_COLOR = "#f59e0b";

/** The area drawn to filter by: an outline over the features. */
export const areaStyle = new Style({
  stroke: new Stroke({ color: AREA_COLOR, width: 2, lineDash: [6, 4] }),
  fill: new Fill({ color: "rgba(245, 158, 11, 0.06)" }),
});
