import {
  customType,
  index,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * A typed PostGIS area column. Drizzle's own `geometry()` models points only:
 * given `type: "polygon"` it still emits `geometry(point)` with no SRID.
 * Read and written through PostGIS functions (GeoJSON in and out), never as
 * a driver value, so its TS side is the raw text.
 *
 * MultiPolygon, not Polygon: the map lets a user draw a ring that crosses
 * itself, which ST_Intersects can reject outright (a TopologyException), so
 * a shape is stored repaired by ST_MakeValid — and the repair of a bow-tie
 * is two polygons.
 */
const multiPolygon4326 = customType<{ data: string; driverData: string }>({
  dataType() {
    return "geometry(MultiPolygon, 4326)";
  },
});

/**
 * Areas drawn on a Dataset's map to filter it. Kept here, beside the staging
 * tables, so a filter can intersect a raw table's `geom` with one in SQL.
 *
 * Referred to by id everywhere else: the map's tile URLs are GET requests
 * issued dozens at a time, and a polygon's vertices would ride in each one.
 * EPSG:4326 — the map's own projection — so a drawn shape goes in
 * as drawn, with no transform.
 */
export const drawnAreas = pgTable(
  "drawn_areas",
  {
    id: text("id").primaryKey(),
    datasetId: text("dataset_id").notNull(),
    geom: multiPolygon4326("geom").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("drawn_areas_dataset_idx").on(table.datasetId)],
);
