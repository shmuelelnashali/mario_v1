import "server-only";

import { sql } from "drizzle-orm";

import { getWorkDb } from "@/core/db/work";
import {
  listStagingColumns,
  stagingGeometrySql,
  stagingRawIdSql,
  stagingRawSql,
  stagingSelectSql,
} from "@/core/physical";

import type {
  DatasetFeature,
  FeatureBbox,
  IdentifyFeatureBody,
} from "../schemas";

/**
 * The feature a map click meant: within `tolerance` degrees of the point,
 * closest first, then smallest — among overlapping polygons the small one is
 * nearly always the one meant (as the POC settled on). mario_id breaks the
 * last ties so the same click always answers the same. ST_DWithin uses the
 * raw table's GiST index.
 */
export async function identifyFeature(
  rawTable: string,
  click: IdentifyFeatureBody,
): Promise<string | null> {
  const geom = stagingGeometrySql();
  const point = sql`ST_SetSRID(ST_MakePoint(${click.lon}, ${click.lat}), 4326)`;
  const result = await getWorkDb().execute<{ mario_id: string }>(
    sql`SELECT ${stagingRawIdSql()}::text AS mario_id
          FROM ${stagingRawSql(rawTable)}
         WHERE ST_DWithin(${geom}, ${point}, ${click.tolerance})
         ORDER BY ST_Distance(${geom}, ${point}), ST_Area(${geom}), ${stagingRawIdSql()}
         LIMIT 1`,
  );
  return result.rows[0]?.mario_id ?? null;
}

type FeatureRow = {
  geometry: Record<string, unknown> | null;
  min_x: number | null;
  min_y: number | null;
  max_x: number | null;
  max_y: number | null;
  properties: Record<string, unknown>;
};

function toBbox(row: FeatureRow): FeatureBbox | null {
  if (
    row.min_x == null ||
    row.min_y == null ||
    row.max_x == null ||
    row.max_y == null
  ) {
    return null;
  }
  return [row.min_x, row.min_y, row.max_x, row.max_y];
}

/**
 * One raw row by mario_id, with its geometry as GeoJSON when the table has
 * `geom`. Fetched on its own rather than read from the rendered tiles: a tile
 * is capped at max_features at low zoom, so the row asked for may not be in
 * it at all. Properties keep the table's column order (row_to_json, not
 * jsonb), geometry left out. Without `geom`, geometry and bbox stay null.
 */
export async function findFeature(
  rawTable: string,
  marioId: string,
  options?: { hasGeometry?: boolean },
): Promise<DatasetFeature | null> {
  const hasGeometry = options?.hasGeometry ?? true;
  const columns = await listStagingColumns(rawTable);
  const selectList = sql.join(
    columns.map((column) => stagingSelectSql("raw", column.name)),
    sql`, `,
  );
  const propertiesSql = sql`(SELECT row_to_json(p) FROM (SELECT ${selectList}) AS p) AS properties`;
  const result = hasGeometry
    ? await getWorkDb().execute<FeatureRow>(
        sql`SELECT ST_AsGeoJSON(${stagingGeometrySql()})::json AS geometry,
                   ST_XMin(${stagingGeometrySql()}) AS min_x,
                   ST_YMin(${stagingGeometrySql()}) AS min_y,
                   ST_XMax(${stagingGeometrySql()}) AS max_x,
                   ST_YMax(${stagingGeometrySql()}) AS max_y,
                   ${propertiesSql}
              FROM ${stagingRawSql(rawTable)}
             WHERE ${stagingRawIdSql()} = ${marioId}`,
      )
    : await getWorkDb().execute<FeatureRow>(
        sql`SELECT NULL::json AS geometry,
                   NULL::float8 AS min_x, NULL::float8 AS min_y,
                   NULL::float8 AS max_x, NULL::float8 AS max_y,
                   ${propertiesSql}
              FROM ${stagingRawSql(rawTable)}
             WHERE ${stagingRawIdSql()} = ${marioId}`,
      );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    mario_id: marioId,
    geometry: row.geometry,
    bbox: toBbox(row),
    properties: row.properties,
  };
}
