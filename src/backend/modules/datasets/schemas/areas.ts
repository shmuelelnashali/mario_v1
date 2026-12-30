import { z } from "zod";

/**
 * Most vertices accepted in one drawn ring. A hand-drawn area has tens; the
 * cap only keeps one request from storing an arbitrarily large shape.
 */
const MAX_RING_POINTS = 5_000;

/**
 * Longitude, then latitude. The API document describes it as an array of two
 * numbers: a tuple would come out without the `items` every array must have.
 */
const position = z
  .tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])
  .meta({
    type: "array",
    items: { type: "number" },
    minItems: 2,
    maxItems: 2,
    description: "Longitude (-180 to 180), then latitude (-90 to 90)",
  });

/**
 * A polygon drawn on the map, as GeoJSON in EPSG:4326 (the map's own
 * projection). One outer ring; a closed ring repeats its first point, so four
 * positions is the smallest triangle.
 */
export const createAreaBodySchema = z.object({
  geometry: z.object({
    type: z.literal("Polygon"),
    coordinates: z
      .array(z.array(position).min(4).max(MAX_RING_POINTS))
      .length(1),
  }),
});

/** An area's id, as the filter requests carry it. */
export const areaIdSchema = z.string().min(1).max(40);

export const createdAreaSchema = z.object({ id: z.string() });

/** A stored area, to draw again on the map (GeoJSON MultiPolygon, EPSG:4326). */
export const drawnAreaSchema = z.object({
  id: z.string(),
  geometry: z.record(z.string(), z.unknown()),
});

export type CreateAreaBody = z.infer<typeof createAreaBodySchema>;
export type CreatedArea = z.infer<typeof createdAreaSchema>;
export type DrawnArea = z.infer<typeof drawnAreaSchema>;
