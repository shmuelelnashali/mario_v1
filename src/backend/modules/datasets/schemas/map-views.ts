import { z } from "zod";

import { selectionSummaryBodySchema } from "./rows";

/**
 * The filter on screen, for the map: the same filter model and drawn area the
 * grids send with their rows and counts.
 */
// A copy, not the same object: each is registered under its own OpenAPI name.
export const createMapViewBodySchema = selectionSummaryBodySchema.extend({});

/**
 * The view the map's tiles carry as `?view=`, or null when nothing filters
 * (every feature then matches, and the tiles need no view).
 */
export const createdMapViewSchema = z.object({
  id: z.string().nullable(),
});

export type CreateMapViewBody = z.infer<typeof createMapViewBodySchema>;
export type CreatedMapView = z.infer<typeof createdMapViewSchema>;
