import { z } from "zod";

/** Widest click slack accepted, in degrees (EPSG:4326 map units). */
const MAX_TOLERANCE_DEG = 1;

/**
 * A map click, asked of PostGIS: the WebGL tile layer cannot hit-test, so
 * the browser sends the point and the slack (a few pixels, in degrees).
 */
export const identifyFeatureBodySchema = z.object({
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
  tolerance: z.number().positive().max(MAX_TOLERANCE_DEG),
});

/** mario_id is a uuid in every staging table; a malformed one is a 422. */
export const featureIdSchema = z.uuid();

export type IdentifyFeatureBody = z.infer<typeof identifyFeatureBodySchema>;

/** The feature closest to the click, or null for empty ground. */
export type IdentifiedFeature = { mario_id: string | null };

/** [minX, minY, maxX, maxY] in EPSG:4326. */
export type FeatureBbox = [number, number, number, number];

/**
 * One feature of a Dataset's raw table: its geometry (GeoJSON, EPSG:4326)
 * for the map's highlight and fly-to, and its raw columns for the details
 * card. Geometry and bbox are null when the row has no geometry.
 */
export type DatasetFeature = {
  mario_id: string;
  geometry: Record<string, unknown> | null;
  bbox: FeatureBbox | null;
  properties: Record<string, unknown>;
};

export const identifiedFeatureSchema = z.object({
  mario_id: z.string().nullable(),
});

export const datasetFeatureSchema = z.object({
  mario_id: z.string(),
  geometry: z.record(z.string(), z.unknown()).nullable(),
  bbox: z.array(z.number()).length(4).nullable(),
  properties: z.record(z.string(), z.unknown()),
});
