import { configureApiClient } from "@/shared/api/client";
import { datasetsCreateArea } from "@/shared/api/generated";
import type { CreateAreaBody } from "@/shared/api/generated";

/** A polygon drawn on the map: GeoJSON in EPSG:4326, one outer ring. */
export type AreaGeometry = CreateAreaBody["geometry"];

/** Raised for a shape the server stores nothing for: it encloses no area. */
export class EmptyAreaError extends Error {}

/** The detail the server sends for that shape (`service/areas.ts`). */
const EMPTY_AREA_DETAIL = "The drawn area has no area";

/**
 * Store a drawn area and return its id. The filter requests and the map's
 * tiles carry the id from then on, never the vertices.
 */
export async function createArea(
  datasetId: string,
  geometry: AreaGeometry,
): Promise<string> {
  configureApiClient();
  const result = await datasetsCreateArea({
    path: { datasetId },
    body: { geometry },
  });
  if (result.error || !result.data) {
    const detail =
      result.error &&
      typeof result.error === "object" &&
      "detail" in result.error
        ? result.error.detail
        : null;
    throw detail === EMPTY_AREA_DETAIL
      ? new EmptyAreaError(detail)
      : new Error("Failed to store the drawn area");
  }
  return result.data.id;
}
