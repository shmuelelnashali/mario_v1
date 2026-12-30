import "server-only";

import { and, eq, sql, type SQL } from "drizzle-orm";

import { drawnAreas } from "@/core/db/schema/work";
import { getWorkDb } from "@/core/db/work";

import type { CreateAreaBody } from "../schemas";

/**
 * A drawn polygon as the column stores it: repaired by ST_MakeValid (a ring
 * that crosses itself is invalid, and ST_Intersects can reject it outright),
 * its polygons kept (CollectionExtract 3), and widened to a MultiPolygon —
 * the repair of a bow-tie is two polygons.
 */
function storedShapeSql(geometry: CreateAreaBody["geometry"]): SQL {
  const geoJson = JSON.stringify(geometry);
  return sql`ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${geoJson}), 4326)), 3))`;
}

/**
 * False for a shape with no area left after repair: every point on one line,
 * or a ring folded onto itself. Stored, it would filter every row out.
 */
export async function hasArea(
  geometry: CreateAreaBody["geometry"],
): Promise<boolean> {
  const result = await getWorkDb().execute<{ has_area: boolean }>(
    sql`SELECT NOT ST_IsEmpty(${storedShapeSql(geometry)}) AS has_area`,
  );
  return result.rows[0]?.has_area === true;
}

export async function insertArea(input: {
  id: string;
  datasetId: string;
  geometry: CreateAreaBody["geometry"];
  createdBy: string;
}): Promise<void> {
  await getWorkDb()
    .insert(drawnAreas)
    .values({
      id: input.id,
      datasetId: input.datasetId,
      geom: storedShapeSql(input.geometry),
      createdBy: input.createdBy,
    });
}

/** The area as GeoJSON, or null when the Dataset has no area of that id. */
export async function findAreaGeometry(
  datasetId: string,
  areaId: string,
): Promise<Record<string, unknown> | null> {
  const [row] = await getWorkDb()
    .select({ geometry: sql<string>`ST_AsGeoJSON(${drawnAreas.geom})` })
    .from(drawnAreas)
    .where(and(eq(drawnAreas.id, areaId), eq(drawnAreas.datasetId, datasetId)));
  return row ? (JSON.parse(row.geometry) as Record<string, unknown>) : null;
}

/** Every area drawn on a Dataset, when the Dataset itself is deleted. */
export async function deleteDatasetAreas(datasetId: string): Promise<void> {
  await getWorkDb()
    .delete(drawnAreas)
    .where(eq(drawnAreas.datasetId, datasetId));
}
