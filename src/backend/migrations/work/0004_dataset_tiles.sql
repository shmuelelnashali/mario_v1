-- Martin function source: MVT tiles of one Dataset's raw staging table on the
-- EPSG:4326 grid. Published by Martin as
--   /dataset_tiles/{z}/{x}/{y}?table=<stg_raw_…>
-- One function for every Dataset: Martin discovers functions only at startup,
-- so a per-table source would never see tables created by later uploads.
--
-- The table name arrives from the URL. It is used as an identifier only after
-- it matches the raw staging pattern, exists, and has the `geom` column the
-- import builds; anything else returns an empty tile.
--
-- Grid: zoom 0 is two 180-degree tiles (x 0..1, y 0), origin [-180, 90],
-- y growing south — the same grid as the map's OpenLayers TileGrid
-- (shared/map/tile-grid.ts, 0.703125 / 2^z deg/px at 256px).
--
-- Per zoom band: simplify, cull geometries too small to see, and cap the
-- feature count. Survivors are ranked largest first, mario_id as tiebreak, so
-- a capped tile returns the same subset on every request instead of
-- flickering. The measure follows the geometry's dimension: polygons by area,
-- lines by length, points never culled (both are 0 for a point).
--
-- mario_id is a uuid, which MVT cannot carry as a feature id, so it rides
-- along as a property.
CREATE OR REPLACE FUNCTION public.dataset_tiles(
  z integer,
  x integer,
  y integer,
  query_params json DEFAULT '{}'::json
)
  RETURNS bytea
  LANGUAGE plpgsql
  STABLE
  PARALLEL SAFE
AS $$
DECLARE
  requested_table text := query_params->>'table';
  tile_deg        double precision := 180.0 / (2 ^ z);
  bounds          geometry;
  simplify_tol    double precision;
  min_area        double precision;
  min_length      double precision;
  max_features    integer;
  mvt             bytea;
BEGIN
  IF requested_table IS NULL
     OR requested_table !~ '^stg_raw_[a-z0-9]{1,16}$'
     OR NOT EXISTS (
       SELECT 1
         FROM public.geometry_columns
        WHERE f_table_schema = 'public'
          AND f_table_name = requested_table
          AND f_geometry_column = 'geom'
     ) THEN
    RETURN ''::bytea;
  END IF;

  bounds := ST_MakeEnvelope(
    -180.0 + x * tile_deg,
    90.0 - (y + 1) * tile_deg,
    -180.0 + (x + 1) * tile_deg,
    90.0 - y * tile_deg,
    4326
  );

  -- Tolerances in degrees (areas in deg²), the units of the 4326 grid.
  IF z <= 4 THEN
    simplify_tol := 0.05;    min_area := 0.000001;  min_length := 0.2;  max_features := 3000;
  ELSIF z <= 7 THEN
    simplify_tol := 0.005;   min_area := 0.0000002; min_length := 0.05; max_features := 8000;
  ELSIF z <= 10 THEN
    simplify_tol := 0.0005;  min_area := 0.0;       min_length := 0.0;  max_features := 15000;
  ELSIF z <= 13 THEN
    simplify_tol := 0.00005; min_area := 0.0;       min_length := 0.0;  max_features := 25000;
  ELSE
    simplify_tol := 0.0;     min_area := 0.0;       min_length := 0.0;  max_features := 50000;
  END IF;

  EXECUTE format(
    $q$
    SELECT ST_AsMVT(tile, 'dataset', 4096, 'geom')
      FROM (
        SELECT
          ST_AsMVTGeom(
            CASE WHEN $1 > 0 THEN ST_Simplify(t.geom, $1, true) ELSE t.geom END,
            $2::box2d, 4096, 64, true
          ) AS geom,
          t.mario_id::text AS mario_id
        FROM public.%I t
        WHERE t.geom && $2
          AND CASE ST_Dimension(t.geom)
                WHEN 2 THEN ($3 = 0.0 OR ST_Area(t.geom) >= $3)
                WHEN 1 THEN ($5 = 0.0 OR ST_Length(t.geom) >= $5)
                ELSE true
              END
        ORDER BY
          CASE ST_Dimension(t.geom)
            WHEN 2 THEN ST_Area(t.geom)
            WHEN 1 THEN ST_Length(t.geom)
            ELSE 0
          END DESC,
          t.mario_id
        LIMIT $4
      ) AS tile
     WHERE tile.geom IS NOT NULL
    $q$,
    requested_table
  ) INTO mvt USING simplify_tol, bounds, min_area, max_features, min_length;

  RETURN COALESCE(mvt, ''::bytea);
END;
$$;
